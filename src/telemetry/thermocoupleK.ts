/**
 * NIST ITS-90 Type K Thermocouple polynomials (mV <-> °C)
 * with cold-junction compensation.
 */

function evalPoly(x: number, coeffs: readonly number[]): number {
  let sum = 0;
  for (let i = coeffs.length - 1; i >= 0; i--) {
    sum = sum * x + coeffs[i];
  }
  return sum;
}

// Forward Type K: °C -> mV (0 to 1372 °C, plus exponential term)
const TYPE_K_FWD_POS = [
  -0.17600413686e-1,
  0.38921204975e-1,
  0.18558770032e-4,
  -0.99457592874e-7,
  0.31840945719e-9,
  -0.56072844889e-12,
  0.56075059059e-15,
  -0.32020720003e-18,
  0.97151147152e-22,
  -0.12104721275e-25,
] as const;

// Forward Type K: °C -> mV (-270 to 0 °C)
const TYPE_K_FWD_NEG = [
  0.0,
  0.39450128025e-1,
  0.23622373598e-4,
  -0.32858906784e-6,
  -0.49904828777e-8,
  -0.67509059173e-10,
  -0.57410327428e-12,
  -0.31088872894e-14,
  -0.10451609365e-16,
  -0.19889266878e-19,
  -0.16322697486e-22,
] as const;

// Inverse Type K: mV -> °C (-5.891 to 0 mV, -200 to 0 °C)
const TYPE_K_INV_NEG = [
  0.0,
  2.5173462e1,
  -1.1662878,
  -1.0833638,
  -8.977354e-1,
  -3.7342377e-1,
  -8.6632643e-2,
  -1.0450598e-2,
  -5.1920577e-4,
] as const;

// Inverse Type K: mV -> °C (0 to 20.644 mV, 0 to 500 °C)
const TYPE_K_INV_MID = [
  0.0,
  2.508355e1,
  7.860106e-2,
  -2.503131e-1,
  8.31527e-2,
  -1.228034e-2,
  9.804036e-4,
  -4.41303e-5,
  1.057734e-6,
  -1.052755e-8,
] as const;

// Inverse Type K: mV -> °C (20.644 to 54.886 mV, 500 to 1372 °C)
const TYPE_K_INV_HIGH = [
  -1.318058e2,
  4.830222e1,
  -1.646031,
  5.464731e-2,
  -9.650715e-4,
  8.802193e-6,
  -3.11081e-8,
] as const;

export function typeKTempToMv(tempC: number): number {
  if (tempC < 0) {
    return evalPoly(tempC, TYPE_K_FWD_NEG);
  }
  const poly = evalPoly(tempC, TYPE_K_FWD_POS);
  const expTerm = 0.1185976 * Math.exp(-0.1183432e-3 * (tempC - 126.9686) ** 2);
  return poly + expTerm;
}

export function typeKMvToTemp(mv: number): number {
  if (mv < 0) return evalPoly(mv, TYPE_K_INV_NEG);
  if (mv <= 20.644) return evalPoly(mv, TYPE_K_INV_MID);
  return evalPoly(mv, TYPE_K_INV_HIGH);
}

/**
 * Convert raw thermocouple voltage (Volts) + cold-junction temperature (°C)
 * into compensated Type K temperature (°C).
 */
export function voltageToTypeKC(volts: number, coldJunctionC: number): number {
  const cjMv = typeKTempToMv(coldJunctionC);
  const totalMv = cjMv + volts * 1000;
  return typeKMvToTemp(totalMv);
}
