export const RELIEF_VERTEX = /* glsl */ `
  attribute float aElev;
  attribute vec2 aSlope;

  uniform float uSea;
  uniform float uExag;
  uniform float uMetersPerUnit;

  varying float vH;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec2 vUvGrid;

  void main() {
    float y = (max(aElev, uSea) / uMetersPerUnit) * uExag;
    vH = aElev;
    vNormal = normalize(vec3(
      -(aSlope.x / uMetersPerUnit) * uExag,
      1.0,
      -(aSlope.y / uMetersPerUnit) * uExag
    ));
    vUvGrid = vec2(position.x, position.z) * 0.5 + 0.5;
    vec4 world = modelMatrix * vec4(position.x, y, position.z, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

export const RELIEF_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uSea;
  uniform vec3 uLightDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uGroundColor;
  uniform vec3 uHazeColor;
  uniform float uHazeDensity;
  uniform float uExposure;
  uniform float uContour;
  uniform float uWire;

  varying float vH;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec2 vUvGrid;

  vec3 acesFilm(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  vec3 waterColor(float depth) {
    float t = clamp(depth / 6000.0, 0.0, 1.0);
    vec3 shallow = vec3(0.20, 0.55, 0.62);
    vec3 mid = vec3(0.05, 0.26, 0.45);
    vec3 deep = vec3(0.015, 0.05, 0.14);
    vec3 c = mix(shallow, mid, smoothstep(0.0, 0.28, t));
    return mix(c, deep, smoothstep(0.4, 1.0, t));
  }

  vec3 seabedColor(float depth) {
    float t = clamp(depth / 6000.0, 0.0, 1.0);
    vec3 sand = vec3(0.78, 0.73, 0.58);
    vec3 silt = vec3(0.56, 0.55, 0.45);
    vec3 rock = vec3(0.33, 0.36, 0.36);
    vec3 c = mix(sand, silt, smoothstep(0.03, 0.30, t));
    return mix(c, rock, smoothstep(0.35, 0.90, t));
  }

  vec3 landColor(float h) {
    float t = clamp(h / 3600.0, 0.0, 1.0);
    vec3 grass = vec3(0.26, 0.47, 0.28);
    vec3 forest = vec3(0.19, 0.35, 0.22);
    vec3 dry = vec3(0.58, 0.55, 0.36);
    vec3 rock = vec3(0.52, 0.48, 0.43);
    vec3 snow = vec3(0.93, 0.95, 0.97);
    vec3 c = mix(grass, forest, smoothstep(0.05, 0.35, t));
    c = mix(c, dry, smoothstep(0.35, 0.55, t));
    c = mix(c, rock, smoothstep(0.55, 0.75, t));
    return mix(c, snow, smoothstep(0.80, 0.98, t));
  }

  float contourLine(float h, float spacing) {
    float f = h / spacing;
    float d = abs(fract(f + 0.5) - 0.5);
    float w = fwidth(f) * 1.2;
    return 1.0 - smoothstep(0.0, max(w, 0.001), d);
  }

  void main() {
    bool submerged = vH < uSea;
    float depth = submerged ? (uSea - vH) : 0.0;
    vec3 viewDir = normalize(cameraPosition - vWorld);

    vec3 n = normalize(vNormal);
    if (submerged) n = vec3(0.0, 1.0, 0.0);

    vec3 base = submerged
      ? waterColor(depth)
      : (vH < 0.0 ? seabedColor(-vH) : landColor(vH));

    float ndl = max(dot(n, uLightDir), 0.0);
    vec3 ambient = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5) * 0.6;
    vec3 col = base * (ambient + uSunColor * ndl);

    if (!submerged) {
      vec3 halfDir = normalize(uLightDir + viewDir);
      float spec = pow(max(dot(n, halfDir), 0.0), 64.0);
      col += uSunColor * spec * 0.08;
    } else {
      float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
      col = mix(col, uSkyColor * 0.5, fres * 0.3);
      vec3 halfDir = normalize(uLightDir + viewDir);
      float glint = pow(max(dot(n, halfDir), 0.0), 240.0);
      col += uSunColor * glint * 0.8;
    }

    float shore = 1.0 - smoothstep(0.0, 25.0, abs(vH - uSea));
    col = mix(col, vec3(0.90, 0.96, 1.0), shore * 0.20);

    if (uContour > 0.5 && !submerged) {
      float line = contourLine(vH, 100.0);
      col = mix(col, col * 0.45 + vec3(0.12, 0.09, 0.03), line * 0.7);
    }

    if (uWire > 0.5) {
      // Triangle-edge wireframe from grid UVs, faded with view distance.
      vec2 g = vUvGrid * 512.0;
      vec2 grid = abs(fract(g - 0.5) - 0.5);
      float edge = 1.0 - smoothstep(0.0, fwidth(g).x * 1.5 + 0.001, min(grid.x, grid.y));
      float fade = 1.0 - smoothstep(0.0, 30.0, length(cameraPosition - vWorld));
      col = mix(col, vec3(0.02, 0.03, 0.04), edge * 0.55 * fade);
    }

    float haze = 1.0 - exp(-length(cameraPosition - vWorld) * uHazeDensity);
    col = mix(col, uHazeColor, haze);

    col = acesFilm(col * uExposure);
    gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
  }
`
