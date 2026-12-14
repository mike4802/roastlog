import { debugLog } from './debug';
import { voltageToTypeKC } from './thermocoupleK';
import type {
  ReadingListener,
  StatusListener,
  TelemetryReading,
  TelemetrySource,
  TelemetryStatus,
} from './types';

interface USBEndpointLike {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  packetSize: number;
}

interface USBAlternateInterfaceLike {
  alternateSetting: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  endpoints: USBEndpointLike[];
}

interface USBInterfaceLike {
  interfaceNumber: number;
  alternate: USBAlternateInterfaceLike;
  alternates: USBAlternateInterfaceLike[];
  claimed: boolean;
}

interface USBConfigurationLike {
  configurationValue: number;
  interfaces: USBInterfaceLike[];
}

interface USBDeviceLike {
  opened: boolean;
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
  serialNumber?: string;
  configuration: USBConfigurationLike | null;
  configurations: USBConfigurationLike[];
  open(): Promise<void>;
  close(): Promise<void>;
  reset(): Promise<void>;
  clearHalt(direction: 'in' | 'out', endpointNumber: number): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  transferIn(
    endpointNumber: number,
    length: number
  ): Promise<{ status: string; data?: DataView }>;
}

interface NavigatorWithUSB extends Navigator {
  usb?: {
    requestDevice(options: {
      filters: { vendorId?: number; productId?: number }[];
    }): Promise<USBDeviceLike>;
  };
}

/**
 * Zero-driver Chrome WebUSB adapter for the Phidget 1048_2 (4-Input Thermocouple).
 *
 * 21-byte packet layout (little-endian):
 *   bytes 0..15  : 4 x float32 thermocouple voltages (Volts) for CH0..CH3
 *   bytes 16..19 : float32 cold-junction / ambient temperature (°C)
 *   byte  20     : uint8 bitmask of open-circuit / saturated channels (bits 0..3)
 *
 * Maps CH0 -> BT and CH1 -> ET, averaging ~31.25 Hz packets into a 1 Hz stream.
 */
export class Phidget1048Source implements TelemetrySource {
  readonly id = 'phidget-1048';
  readonly name = 'Phidget 1048_2 (WebUSB)';
  readonly description = 'Direct Chrome WebUSB connection to Phidget 1048_2 (Type K, CH0=BT, CH1=ET)';

  private status: TelemetryStatus = 'disconnected';
  private errorMessage: string | null = null;
  private readingListeners = new Set<ReadingListener>();
  private statusListeners = new Set<StatusListener>();

  private device: USBDeviceLike | null = null;
  private claimedInterface: number | null = null;
  private keepReading = false;
  private loopPromise: Promise<void> | null = null;

  private btSum = 0;
  private etSum = 0;
  private etCount = 0;
  private sampleCount = 0;
  private lastEmitMs = 0;

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'usb' in navigator;
  }

  getStatus(): TelemetryStatus {
    return this.status;
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  async connect(): Promise<void> {
    const nav = navigator as NavigatorWithUSB;
    if (!nav.usb) {
      this.setStatus('error', 'WebUSB API not supported in this browser. Use Chrome or Edge.');
      return;
    }

    this.setStatus('connecting');
    try {
      debugLog('Phidget1048 WebUSB', 'connect(): calling requestDevice');
      const dev = await nav.usb.requestDevice({
        filters: [{ vendorId: 0x06c2 }],
      });
      debugLog('Phidget1048 WebUSB', 'connect(): got device, opened=', dev.opened);

      await dev.open();
      debugLog('Phidget1048 WebUSB', 'connect(): open() done');

      if (!dev.configuration && dev.configurations.length > 0) {
        debugLog('Phidget1048 WebUSB', 'connect(): selectConfiguration');
        await dev.selectConfiguration(dev.configurations[0].configurationValue);
      }

      this.device = dev;
      this.resetAccumulator();

      const interfaces = dev.configuration?.interfaces ?? [];
      const targetIface =
        interfaces.find((i) => i.alternate.interfaceClass === 0xff) ?? interfaces[0];

      if (!targetIface) {
        this.setStatus('error', 'No USB interfaces found on Phidget device.');
        return;
      }

      debugLog('Phidget1048 WebUSB', 'connect(): claimInterface', targetIface.interfaceNumber);
      await dev.claimInterface(targetIface.interfaceNumber);
      this.claimedInterface = targetIface.interfaceNumber;
      debugLog('Phidget1048 WebUSB', 'connect(): claimInterface done');

      const inEndpoint = targetIface.alternate.endpoints.find((e) => e.direction === 'in');
      if (!inEndpoint) {
        this.setStatus('error', 'No IN endpoint found on Phidget device.');
        return;
      }

      this.keepReading = true;
      this.packetCount = 0;
      this.lastEmitMs = Date.now();
      debugLog('Phidget1048 WebUSB', 'Connected:', {
        productName: dev.productName,
        vendorId: `0x${dev.vendorId.toString(16)}`,
        productId: `0x${dev.productId.toString(16)}`,
        interface: targetIface.interfaceNumber,
        inEndpoint: inEndpoint.endpointNumber,
      });
      this.setStatus('connected', `${dev.productName ?? 'Phidget 1048_2'} (CH0=BT, CH1=ET)`);
      this.loopPromise = this.readLoop(inEndpoint.endpointNumber, inEndpoint.packetSize || 64);

      window.setTimeout(() => {
        if (this.keepReading && this.status === 'connected' && this.packetCount === 0) {
          debugLog('Phidget1048 WebUSB', 'No packets received after 3s on ep=', inEndpoint.endpointNumber);
          this.setStatus(
            'connected',
            'No USB packets received — unplug & replug Phidget USB, then reconnect'
          );
        }
      }, 3000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to open Phidget via WebUSB';
      this.setStatus('error', msg);
    }
  }

  async disconnect(): Promise<void> {
    debugLog('Phidget1048 WebUSB', 'disconnect(): start, opened=', this.device?.opened);
    this.keepReading = false;
    try {
      if (this.loopPromise) {
        await Promise.race([
          this.loopPromise,
          new Promise<void>((resolve) => window.setTimeout(resolve, 250)),
        ]);
        this.loopPromise = null;
      }
      if (this.device) {
        if (this.claimedInterface !== null) {
          await this.device.releaseInterface(this.claimedInterface).then(
            () => debugLog('Phidget1048 WebUSB', 'disconnect(): releaseInterface ok'),
            (e) => debugLog('Phidget1048 WebUSB', 'disconnect(): releaseInterface failed:', e)
          );
          this.claimedInterface = null;
        }
        if (this.device.opened) {
          await this.device.close().then(
            () => debugLog('Phidget1048 WebUSB', 'disconnect(): close() ok'),
            (e) => debugLog('Phidget1048 WebUSB', 'disconnect(): close() failed:', e)
          );
        }
        this.device = null;
      }
    } catch (e) {
      debugLog('Phidget1048 WebUSB', 'disconnect(): error:', e);
    } finally {
      this.setStatus('disconnected');
      debugLog('Phidget1048 WebUSB', 'disconnect(): done');
    }
  }

  onReading(cb: ReadingListener): () => void {
    this.readingListeners.add(cb);
    return () => this.readingListeners.delete(cb);
  }

  onStatusChange(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private resetAccumulator() {
    this.btSum = 0;
    this.etSum = 0;
    this.etCount = 0;
    this.sampleCount = 0;
  }

  private packetCount = 0;

  private async readLoop(endpointNumber: number, packetSize: number) {
    debugLog('Phidget1048 WebUSB', 'readLoop(): start ep=', endpointNumber, 'size=', packetSize);
    while (this.keepReading && this.device) {
      try {
        const res = await this.device.transferIn(endpointNumber, packetSize);
        if (this.packetCount < 3) {
          debugLog('Phidget1048 WebUSB', 'transferIn:', res.status, res.data?.byteLength);
        }
        if (res.status === 'ok' && res.data && res.data.byteLength >= 21) {
          this.packetCount++;
          this.handlePacket(res.data);
        } else if (res.status === 'stall') {
          debugLog('Phidget1048 WebUSB', 'readLoop(): endpoint stalled, clearing halt');
          await this.device.clearHalt('in', endpointNumber).catch(() => {});
        }
      } catch (err) {
        debugLog('Phidget1048 WebUSB', 'readLoop() catch:', err, 'keepReading=', this.keepReading);
        if (this.keepReading) {
          const msg = err instanceof Error ? err.message : 'WebUSB transferIn error';
          this.setStatus('error', msg);
        }
        break;
      }
    }
    debugLog('Phidget1048 WebUSB', 'readLoop(): exited');
  }

  private handlePacket(view: DataView) {
    const ch0Volts = view.getFloat32(0, true);
    const ch1Volts = view.getFloat32(4, true);
    const ambientC = view.getFloat32(16, true);
    const openFlags = view.getUint8(20);

    const ch0Open = (openFlags & 0x01) !== 0;
    const ch1Open = (openFlags & 0x02) !== 0;

    if (!ch0Open) {
      this.btSum += voltageToTypeKC(ch0Volts, ambientC);
      this.sampleCount++;
    }
    if (!ch1Open) {
      this.etSum += voltageToTypeKC(ch1Volts, ambientC);
      this.etCount++;
    }

    const now = Date.now();
    if (now - this.lastEmitMs >= 1000) {
      this.lastEmitMs = now;
      if (this.sampleCount === 0) {
        this.emitReading({ error: 'OPEN_CIRCUIT_CH0', timestamp: now });
      } else {
        const btC = Number((this.btSum / this.sampleCount).toFixed(2));
        const etC =
          this.etCount > 0 ? Number((this.etSum / this.etCount).toFixed(2)) : undefined;
        debugLog('Phidget1048 WebUSB', '1Hz emit:', {
          btC,
          etC,
          ambientC,
          samples: this.sampleCount,
        });
        this.emitReading({
          temp: btC,
          et: etC,
          unit: 'C',
          timestamp: now,
        });
      }
      this.resetAccumulator();
    }
  }

  private emitReading(reading: TelemetryReading) {
    this.readingListeners.forEach((cb) => cb(reading));
  }

  private setStatus(status: TelemetryStatus, error?: string) {
    this.status = status;
    this.errorMessage = error ?? null;
    this.statusListeners.forEach((cb) => cb(status, error));
  }
}
