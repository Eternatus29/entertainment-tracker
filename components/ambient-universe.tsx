"use client";

import { useEffect, useRef } from "react";
import type * as ThreeTypes from "three";

export function AmbientUniverse() {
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
            antialias: false,
            powerPreference: "low-power",
          });
        } catch (error) {
          console.warn("The ambient 3D scene is unavailable in this browser.", error);
          return;
        }

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
        renderer.setClearColor(0x000000, 0);
        renderer.domElement.setAttribute("aria-hidden", "true");
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const halfHeight = 8;
        const camera = new THREE.OrthographicCamera(
          -halfHeight,
          halfHeight,
          halfHeight,
          -halfHeight,
          0.1,
          100,
        );
        camera.position.z = 30;

        const field = new THREE.Group();
        scene.add(field);

        const pointCount = window.matchMedia("(max-width: 700px)").matches
          ? 100
          : 220;
        const normalizedX = new Float32Array(pointCount);
        const normalizedY = new Float32Array(pointCount);
        const depth = new Float32Array(pointCount);
        const phase = new Float32Array(pointCount);
        const positions = new Float32Array(pointCount * 3);
        const colors = new Float32Array(pointCount * 3);
        const palette = [
          new THREE.Color(0xa2ed69),
          new THREE.Color(0x75d9e8),
          new THREE.Color(0xb7a6ff),
        ];

        for (let index = 0; index < pointCount; index += 1) {
          normalizedX[index] = Math.random() * 2 - 1;
          normalizedY[index] = Math.random() * 2 - 1;
          depth[index] = (Math.random() - 0.5) * 13;
          phase[index] = Math.random() * Math.PI * 2;
          palette[index % palette.length].toArray(colors, index * 3);
        }

        const pointsGeometry = new THREE.BufferGeometry();
        const positionAttribute = new THREE.BufferAttribute(positions, 3);
        pointsGeometry.setAttribute(
          "position",
          positionAttribute,
        );
        pointsGeometry.setAttribute(
          "color",
          new THREE.BufferAttribute(colors, 3),
        );
        const points = new THREE.Points(
          pointsGeometry,
          new THREE.PointsMaterial({
            size: 2.6,
            sizeAttenuation: false,
            vertexColors: true,
            transparent: true,
            opacity: 0.68,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        points.frustumCulled = false;
        field.add(points);

        const relics = [
          { x: -0.78, y: 0.48, radius: 2.1, color: 0x9fe879 },
          { x: 0.76, y: -0.34, radius: 1.55, color: 0x71d9e8 },
          { x: 0.42, y: 0.82, radius: 0.85, color: 0xb5a0ff },
        ].map((config, index) => {
          const group = new THREE.Group();
          const material = new THREE.MeshBasicMaterial({
            color: config.color,
            wireframe: true,
            transparent: true,
            opacity: index === 2 ? 0.065 : 0.12,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const shell = new THREE.Mesh(
            new THREE.IcosahedronGeometry(config.radius, 1),
            material,
          );
          group.add(shell);
          const orbit = new THREE.Mesh(
            new THREE.TorusGeometry(config.radius * 1.32, 0.009, 4, 64),
            new THREE.MeshBasicMaterial({
              color: config.color,
              transparent: true,
              opacity: index === 2 ? 0.07 : 0.13,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          orbit.rotation.set(0.7 + index * 0.3, 0.35, 0.4);
          group.add(orbit);
          field.add(group);
          return { group, config };
        });

        const rippleGeometry = new THREE.RingGeometry(0.88, 0.92, 56);
        const ripplePool = Array.from({ length: 3 }, (_, index) => {
          const material = new THREE.MeshBasicMaterial({
            color: index === 1 ? 0x75d9e8 : 0xa2ed69,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const mesh = new THREE.Mesh(rippleGeometry, material);
          mesh.visible = false;
          mesh.position.z = 2;
          field.add(mesh);
          return { mesh, material, startedAt: 0 };
        });

        const timer = new THREE.Timer();
        timer.connect(document);
        const motionPreference = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        );
        const pointerTarget = { x: 0, y: 0 };
        const pointer = { x: 0, y: 0 };
        const viewport = { halfWidth: halfHeight, halfHeight };
        let scrollProgress = 0;
        let rippleIndex = 0;
        let animationFrame = 0;
        let isVisible = true;
        let motionEnabled = !motionPreference.matches;
        let pointerActive = false;

        function updateRelicAnchors() {
          for (const { group, config } of relics) {
            group.position.set(
              config.x * viewport.halfWidth,
              config.y * viewport.halfHeight,
              -5,
            );
          }
        }

        function draw(time: number) {
          pointer.x += (pointerTarget.x - pointer.x) * 0.045;
          pointer.y += (pointerTarget.y - pointer.y) * 0.045;
          const pointerX = pointer.x * viewport.halfWidth;
          const pointerY = pointer.y * viewport.halfHeight;
          for (let index = 0; index < pointCount; index += 1) {
            const baseX = normalizedX[index] * viewport.halfWidth;
            const baseY = normalizedY[index] * viewport.halfHeight;
            const dx = baseX - pointerX;
            const dy = baseY - pointerY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const influence = pointerActive
              ? Math.max(0, 1 - distance / 2.6)
              : 0;
            const push = influence * 0.42;
            positionAttribute.setXYZ(
              index,
              baseX +
                Math.sin(time * 0.22 + phase[index]) * 0.08 +
                (pointerActive && distance > 0 ? (dx / distance) * push : 0),
              baseY +
                Math.cos(time * 0.19 + phase[index]) * 0.08 +
                (pointerActive && distance > 0 ? (dy / distance) * push : 0),
              depth[index] + Math.sin(time * 0.16 + phase[index]) * 0.16,
            );
          }
          positionAttribute.needsUpdate = true;

          field.rotation.z = scrollProgress * 0.045;
          field.rotation.x = (pointerActive ? pointer.y : 0) * 0.008;
          field.rotation.y = (pointerActive ? pointer.x : 0) * 0.008;

          relics.forEach(({ group }, index) => {
            group.rotation.x = time * (0.025 + index * 0.008);
            group.rotation.y = -time * (0.035 + index * 0.01);
          });

          ripplePool.forEach(({ mesh, material, startedAt }) => {
            if (!mesh.visible) return;
            const age = time - startedAt;
            const duration = 1.1;
            if (age >= duration) {
              mesh.visible = false;
              return;
            }
            mesh.scale.setScalar(0.15 + age * 4.6);
            mesh.rotation.z = age * 0.16;
            material.opacity = (1 - age / duration) * 0.5;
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
          viewport.halfWidth = halfHeight * (width / height);
          camera.left = -viewport.halfWidth;
          camera.right = viewport.halfWidth;
          camera.top = halfHeight;
          camera.bottom = -halfHeight;
          camera.updateProjectionMatrix();
          updateRelicAnchors();
          timer.update();
          draw(timer.getElapsed());
        }

        function updatePointer(event: PointerEvent) {
          const bounds = mount.getBoundingClientRect();
          if (bounds.width <= 0 || bounds.height <= 0) return;
          pointerTarget.x =
            ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
          pointerTarget.y =
            (0.5 - (event.clientY - bounds.top) / bounds.height) * 2;
          pointerActive = true;
        }

        function createRipple(event: PointerEvent) {
          if (!motionEnabled || !event.isPrimary || event.button !== 0) return;
          updatePointer(event);
          const ripple = ripplePool[rippleIndex];
          rippleIndex = (rippleIndex + 1) % ripplePool.length;
          ripple.mesh.position.set(
            pointerTarget.x * viewport.halfWidth,
            pointerTarget.y * viewport.halfHeight,
            2,
          );
          ripple.mesh.scale.setScalar(0.15);
          ripple.startedAt = timer.getElapsed();
          ripple.material.opacity = 0.5;
          ripple.mesh.visible = true;
          startAnimation();
        }

        function updateScrollProgress() {
          const scrollableHeight =
            document.documentElement.scrollHeight - window.innerHeight;
          scrollProgress =
            scrollableHeight > 0
              ? window.scrollY / scrollableHeight
              : 0;
        }

        function resetPointer() {
          pointerTarget.x = 0;
          pointerTarget.y = 0;
          pointerActive = false;
        }

        function handleMotionPreferenceChange() {
          motionEnabled = !motionPreference.matches;
          if (motionEnabled) {
            startAnimation();
          } else {
            stopAnimation();
            ripplePool.forEach(({ mesh }) => {
              mesh.visible = false;
            });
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

        window.addEventListener("pointermove", updatePointer, {
          passive: true,
        });
        window.addEventListener("pointerdown", createRipple, {
          passive: true,
        });
        window.addEventListener("pointerleave", resetPointer);
        window.addEventListener("scroll", updateScrollProgress, {
          passive: true,
        });
        motionPreference.addEventListener(
          "change",
          handleMotionPreferenceChange,
        );
        document.addEventListener("visibilitychange", handleVisibilityChange);

        updateScrollProgress();
        resize();
        timer.update();
        draw(0);
        startAnimation();

        cleanup = () => {
          stopAnimation();
          resizeObserver.disconnect();
          intersectionObserver?.disconnect();
          window.removeEventListener("pointermove", updatePointer);
          window.removeEventListener("pointerdown", createRipple);
          window.removeEventListener("pointerleave", resetPointer);
          window.removeEventListener("scroll", updateScrollProgress);
          motionPreference.removeEventListener(
            "change",
            handleMotionPreferenceChange,
          );
          document.removeEventListener(
            "visibilitychange",
            handleVisibilityChange,
          );
          timer.dispose();
          const geometries = new Set<ThreeTypes.BufferGeometry>();
          const materialSet = new Set<ThreeTypes.Material>();
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
              geometries.add(object.geometry);
              const objectMaterials = Array.isArray(object.material)
                ? object.material
                : [object.material];
              objectMaterials.forEach((material) => materialSet.add(material));
            }
          });
          geometries.forEach((geometry) => geometry.dispose());
          materialSet.forEach((material) => material.dispose());
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch((error: unknown) => {
        console.error("Could not load the ambient 3D scene.", error);
      });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return <div ref={hostRef} className="ambient-universe" aria-hidden="true" />;
}
