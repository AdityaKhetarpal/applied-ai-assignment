// The dial's geometry: a 240° arc of radius R around the pivot, so 0% sits exactly on the left end of the
// arc and 100% on the right, and every needle stays inside the gauge.
export const CX = 60, CY = 52, R = 42, SWEEP = 240;
const end = (deg: number) => [CX + R * Math.sin((deg * Math.PI) / 180), CY - R * Math.cos((deg * Math.PI) / 180)] as const;
export const [LX, LY] = end(-SWEEP / 2);
export const [RX, RY] = end(SWEEP / 2);
export const ARC = `M${LX.toFixed(2)} ${LY.toFixed(2)} A${R} ${R} 0 1 1 ${RX.toFixed(2)} ${RY.toFixed(2)}`;
