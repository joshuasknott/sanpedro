import * as THREE from 'three'

// Add light to RGB without overwriting the ground material's wetness in the
// floating-point target. Three's additive preset also accumulates alpha.
export const additiveLight = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const
