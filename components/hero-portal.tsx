"use client";

import { useEffect, useRef } from "react";
import type * as ThreeTypes from "three";

export function HeroPortal() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    void import("three")
      .then((THREE) => {
        const host = hostRef.current;
        if (cancelled || !host) return;
        const mount = host;

        let renderer: ThreeTypes.WebGLRenderer;
        try {
          renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: true,
            powerPreference: "low-power",
          });
        } catch (error) {
          console.warn("The 3D hero artwork is unavailable in this browser.", error);
          return;
        }

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setClearColor(0x000000, 0);
        renderer.domElement.setAttribute("aria-hidden", "true");
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
        camera.position.z = 5.4;
        scene.add(new THREE.AmbientLight(0xb9ffd0, 1.5));

        const keyLight = new THREE.PointLight(0x9af15a, 18, 8);
        keyLight.position.set(1.5, 1.8, 2.5);
        scene.add(keyLight);

        const portal = new THREE.Group();
        portal.position.set(0, 0.02, 0);
        scene.add(portal);

        const crystal = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.68, 2),
          new THREE.MeshStandardMaterial({
            color: 0x294638,
            emissive: 0x183f22,
            emissiveIntensity: 1.05,
            metalness: 0.72,
            roughness: 0.24,
            flatShading: true,
          }),
        );
        portal.add(crystal);

        const wireframe = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.98, 1),
          new THREE.MeshBasicMaterial({
            color: 0xb9ff83,
            wireframe: true,
            transparent: true,
            opacity: 0.52,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        portal.add(wireframe);

        const orbitA = new THREE.Mesh(
          new THREE.TorusGeometry(1.3, 0.009, 8, 144),
          new THREE.MeshBasicMaterial({
            color: 0x8fe6db,
            transparent: true,
            opacity: 0.58,
            blending: THREE.AdditiveBlending,
          }),
        );
        orbitA.rotation.set(1.05, 0.3, -0.2);
        portal.add(orbitA);

        const orbitB = new THREE.Mesh(
          new THREE.TorusGeometry(1.55, 0.006, 8, 144),
          new THREE.MeshBasicMaterial({
            color: 0xc4f581,
            transparent: true,
            opacity: 0.36,
            blending: THREE.AdditiveBlending,
          }),
        );
        orbitB.rotation.set(0.6, 1.1, 0.7);
        portal.add(orbitB);

        const starPositions = new Float32Array(150 * 3);
        for (let index = 0; index < 150; index += 1) {
          starPositions[index * 3] = (Math.random() - 0.5) * 4.8;
          starPositions[index * 3 + 1] = (Math.random() - 0.5) * 3.2;
          starPositions[index * 3 + 2] = (Math.random() - 0.5) * 2.5 - 0.3;
        }
        const starGeometry = new THREE.BufferGeometry();
        starGeometry.setAttribute(
          "position",
          new THREE.BufferAttribute(starPositions, 3),
        );
        const stars = new THREE.Points(
          starGeometry,
          new THREE.PointsMaterial({
            color: 0xc8f6c4,
            size: 0.018,
            transparent: true,
            opacity: 0.74,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        scene.add(stars);

        const satelliteColors = [0xb7ff75, 0x78dfe8, 0xd4b2ff];
        const satellites = satelliteColors.map((color) => {
          const satellite = new THREE.Mesh(
            new THREE.SphereGeometry(0.035, 12, 12),
            new THREE.MeshBasicMaterial({
              color,
              blending: THREE.AdditiveBlending,
            }),
          );
          portal.add(satellite);
          return satellite;
        });

        const timer = new THREE.Timer();
        timer.connect(document);
        const motionPreference = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        );
        const pointerTarget = { x: 0, y: 0 };
        const pointer = { x: 0, y: 0 };
        const nearestPanel = mount.closest(".welcome-panel");
        const pointerHost =
          nearestPanel instanceof HTMLElement ? nearestPanel : mount;
        let animationFrame = 0;
        let isVisible = true;
        let motionEnabled = !motionPreference.matches;

        function draw(time: number) {
          pointer.x += (pointerTarget.x - pointer.x) * 0.035;
          pointer.y += (pointerTarget.y - pointer.y) * 0.035;
          portal.rotation.y = time * 0.14 + pointer.x * 0.18;
          portal.rotation.x = pointer.y * 0.12;
          crystal.rotation.y = -time * 0.24;
          crystal.rotation.x = time * 0.1;
          wireframe.rotation.y = time * 0.18;
          wireframe.rotation.z = -time * 0.12;
          orbitA.rotation.z = time * 0.12;
          orbitB.rotation.x = 0.6 + Math.sin(time * 0.24) * 0.08;
          stars.rotation.y = time * 0.012;

          satellites.forEach((satellite, index) => {
            const angle = time * (0.32 + index * 0.05) + index * 2.1;
            satellite.position.set(
              Math.cos(angle) * (1.12 + index * 0.13),
              Math.sin(angle * 1.2) * 0.42,
              Math.sin(angle) * 0.82,
            );
          });

          renderer.render(scene, camera);
        }

        function stopAnimation() {
          if (animationFrame !== 0) {
            window.cancelAnimationFrame(animationFrame);
            animationFrame = 0;
          }
        }

        function animate() {
          animationFrame = 0;
          if (cancelled) return;

          timer.update();
          draw(timer.getElapsed());
          if (motionEnabled && isVisible && !document.hidden) {
            animationFrame = window.requestAnimationFrame(animate);
          }
        }

        function startAnimation() {
          if (
            animationFrame === 0 &&
            motionEnabled &&
            isVisible &&
            !document.hidden
          ) {
            animationFrame = window.requestAnimationFrame(animate);
          }
        }

        function resize() {
          const { width, height } = mount.getBoundingClientRect();
          if (width <= 0 || height <= 0) return;

          renderer.setSize(width, height, false);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
          timer.update();
          draw(timer.getElapsed());
        }

        function handlePointerMove(event: PointerEvent) {
          const bounds = pointerHost.getBoundingClientRect();
          if (bounds.width <= 0 || bounds.height <= 0) return;

          pointerTarget.x =
            ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
          pointerTarget.y =
            ((event.clientY - bounds.top) / bounds.height - 0.5) * -2;
        }

        function resetPointer() {
          pointerTarget.x = 0;
          pointerTarget.y = 0;
        }

        function handleMotionPreferenceChange() {
          motionEnabled = !motionPreference.matches;
          if (motionEnabled) {
            startAnimation();
          } else {
            stopAnimation();
            draw(timer.getElapsed());
          }
        }

        function handleVisibilityChange() {
          if (document.hidden) {
            stopAnimation();
          } else {
            startAnimation();
          }
        }

        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(mount);
        const intersectionObserver =
          typeof IntersectionObserver === "undefined"
            ? null
            : new IntersectionObserver(([entry]) => {
                isVisible = entry.isIntersecting;
                if (isVisible) {
                  startAnimation();
                } else {
                  stopAnimation();
                }
              });
        intersectionObserver?.observe(mount);

        pointerHost.addEventListener("pointermove", handlePointerMove);
        pointerHost.addEventListener("pointerleave", resetPointer);
        motionPreference.addEventListener(
          "change",
          handleMotionPreferenceChange,
        );
        document.addEventListener("visibilitychange", handleVisibilityChange);

        resize();
        timer.update();
        draw(0);
        startAnimation();

        cleanup = () => {
          stopAnimation();
          resizeObserver.disconnect();
          intersectionObserver?.disconnect();
          pointerHost.removeEventListener("pointermove", handlePointerMove);
          pointerHost.removeEventListener("pointerleave", resetPointer);
          motionPreference.removeEventListener(
            "change",
            handleMotionPreferenceChange,
          );
          document.removeEventListener(
            "visibilitychange",
            handleVisibilityChange,
          );
          timer.dispose();
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
              object.geometry.dispose();
              const materials = Array.isArray(object.material)
                ? object.material
                : [object.material];
              materials.forEach((material) => material.dispose());
            }
          });
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch((error: unknown) => {
        console.error("Could not load the 3D hero artwork.", error);
      });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <div ref={hostRef} className="hero-portal" aria-hidden="true">
      <div className="hero-portal-fallback" />
    </div>
  );
}
