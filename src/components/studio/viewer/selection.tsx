"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import type { StudioTheme } from "./types";

/**
 * Selection and hover marking: meshes on SELECT_LAYER / HOVER_LAYER are drawn into a mask, and a
 * full-screen pass traces that mask with a double line, steel blue beside black or white. One of the two always
 * contrasts, whatever the part's material or the background. The selection also gets a fine drafting hatch, and because the mask ignores depth a selected part still shows when it is inside a housing.
 */
export const SELECT_LAYER = 20;
export const HOVER_LAYER = 21;

const FRAG = /* glsl */ `
  uniform sampler2D tMask;
  uniform vec2 uTexel;
  uniform float uDpr;
  uniform vec3 uLine;
  uniform vec3 uHalo;
  varying vec2 vUv;
  vec2 ring(float r) {
    vec2 s = vec2(0.0);
    for (int i = 0; i < 16; i++) {
      float a = float(i) * 0.39269908;
      s = max(s, texture2D(tMask, vUv + vec2(cos(a), sin(a)) * r * uDpr * uTexel).rg);
    }
    return s;
  }
  void main() {
    vec2 c = texture2D(tMask, vUv).rg;
    vec2 r1 = max(ring(1.0), ring(2.0));
    vec2 r2 = max(r1, ring(3.6));
    vec4 o = vec4(0.0);
    // hover: hairline and halo
    float h1 = ring(1.2).g * (1.0 - c.g);
    float h2 = r1.g * (1.0 - c.g);
    o = mix(o, vec4(uHalo, 0.75), h2);
    o = mix(o, vec4(uLine, 0.95), h1);
    // selection: heavier line, halo and hatch
    float d = mod((gl_FragCoord.x + gl_FragCoord.y) / uDpr, 9.0);
    o = mix(o, vec4(uLine, 0.30), c.r * step(d, 1.0));
    o = mix(o, vec4(uHalo, 0.24), c.r * step(1.0, d) * step(d, 2.0));
    o = mix(o, vec4(uHalo, 1.0), r2.r * (1.0 - c.r));
    o = mix(o, vec4(uLine, 1.0), r1.r * (1.0 - c.r));
    if (o.a < 0.01) discard;
    gl_FragColor = o;
  }
`;

export type SelectionHandle = { setActive: (on: boolean) => void };

export function SelectionOverlay({ theme, clipPlane, handleRef }: { theme: StudioTheme; clipPlane: THREE.Plane | null; handleRef: React.MutableRefObject<SelectionHandle | null> }) {
  const invalidate = useThree((s) => s.invalidate);
  const { quad, material, maskSelect, maskHover, target } = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const material = new THREE.ShaderMaterial({
      uniforms: { tMask: { value: target.texture }, uTexel: { value: new THREE.Vector2() }, uDpr: { value: 1 }, uLine: { value: new THREE.Color() }, uHalo: { value: new THREE.Color() } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const mask = (color: number) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending });
    const maskSelect = mask(0xff0000);
    const maskHover = mask(0x00ff00);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    quad.renderOrder = 900;
    quad.visible = false;
    quad.raycast = () => undefined;
    const buffer = new THREE.Vector2();
    const clear = new THREE.Color();
    quad.onBeforeRender = (renderer, scene, camera) => {
      renderer.getDrawingBufferSize(buffer);
      if (target.width !== buffer.x || target.height !== buffer.y) target.setSize(buffer.x, buffer.y);
      material.uniforms.uTexel.value.set(1 / buffer.x, 1 / buffer.y);
      material.uniforms.uDpr.value = renderer.getPixelRatio();
      const prev = {
        rt: renderer.getRenderTarget(),
        override: (scene as THREE.Scene).overrideMaterial,
        background: (scene as THREE.Scene).background,
        layers: camera.layers.mask,
        shadows: renderer.shadowMap.autoUpdate,
        autoClear: renderer.autoClear,
        alpha: renderer.getClearAlpha(),
      };
      renderer.getClearColor(clear);
      const s = scene as THREE.Scene;
      quad.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.autoClear = false;
      s.background = null;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      for (const [layer, mat] of [[SELECT_LAYER, maskSelect], [HOVER_LAYER, maskHover]] as const) {
        camera.layers.set(layer);
        s.overrideMaterial = mat;
        renderer.render(s, camera);
      }
      s.overrideMaterial = prev.override;
      s.background = prev.background;
      camera.layers.mask = prev.layers;
      renderer.shadowMap.autoUpdate = prev.shadows;
      renderer.autoClear = prev.autoClear;
      renderer.setClearColor(clear, prev.alpha);
      renderer.setRenderTarget(prev.rt);
      quad.visible = true;
    };
    return { quad, material, maskSelect, maskHover, target };
  }, []);

  useEffect(() => {
    handleRef.current = {
      setActive(on) {
        quad.visible = on;
        invalidate();
      },
    };
    return () => {
      handleRef.current = null;
    };
  }, [handleRef, quad, invalidate]);

  useEffect(() => {
    const dark = theme === "dark";
    // Written straight to the screen, so the values stay in sRGB.
    material.uniforms.uLine.value.setStyle(dark ? "#8fd2ff" : "#0f6ea6", THREE.LinearSRGBColorSpace);
    material.uniforms.uHalo.value.setStyle(dark ? "#02070b" : "#ffffff", THREE.LinearSRGBColorSpace);
    invalidate();
  }, [theme, material, invalidate]);

  useEffect(() => {
    for (const m of [maskSelect, maskHover]) {
      m.clippingPlanes = clipPlane ? [clipPlane] : [];
      m.needsUpdate = true;
    }
    invalidate();
  }, [clipPlane, maskSelect, maskHover, invalidate]);

  useEffect(
    () => () => {
      quad.geometry.dispose();
      material.dispose();
      maskSelect.dispose();
      maskHover.dispose();
      target.dispose();
    },
    [quad, material, maskSelect, maskHover, target],
  );

  return <primitive object={quad} />;
}
