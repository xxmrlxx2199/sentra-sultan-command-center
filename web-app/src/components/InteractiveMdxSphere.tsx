"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

export default function InteractiveMdxSphere() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // Scene, Camera, Renderer
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.z = 4.5;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    // Group for rotation
    const group = new THREE.Group();
    scene.add(group);

    // 1. Core Sphere with Translucent/Frosted look
    const sphereGeo = new THREE.SphereGeometry(1.25, 64, 64);
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0xffc480,
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.05,
      transmission: 0.65,
      ior: 1.45,
      thickness: 1.2,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    group.add(sphereMesh);

    // 2. Inner warm glowing light sphere
    const innerLight = new THREE.PointLight(0xffa24c, 3.5, 5);
    innerLight.position.set(0, 0, 0);
    group.add(innerLight);

    // 3. Stardust / Crystalline Granular Points (like the frosted granules in mdx.so)
    const particleCount = 2800;
    const particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      // distribute right on and around sphere surface (radius ~ 1.25 to 1.32)
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 1.24 + Math.random() * 0.08;

      const sinPhi = Math.sin(phi);
      positions[i * 3] = r * sinPhi * Math.cos(theta);
      positions[i * 3 + 1] = r * sinPhi * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      // Warm glow inside, crisp icy white on outside
      const isWarm = Math.random() > 0.45;
      colors[i * 3] = isWarm ? 1.0 : 0.95;
      colors[i * 3 + 1] = isWarm ? 0.85 : 0.95;
      colors[i * 3 + 2] = isWarm ? 0.72 : 1.0;
    }

    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const particleMat = new THREE.PointsMaterial({
      size: 0.024,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const particleMesh = new THREE.Points(particleGeo, particleMat);
    group.add(particleMesh);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xfff7ed, 2.0);
    dirLight1.position.set(4, 5, 4);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xdbeafe, 1.2);
    dirLight2.position.set(-4, -2, -3);
    scene.add(dirLight2);

    // Mouse Interaction
    let targetX = 0;
    let targetY = 0;
    const handleMouseMove = (event: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      targetX = x * 0.7;
      targetY = y * 0.7;
    };
    window.addEventListener("mousemove", handleMouseMove);

    // Animation Loop
    let animationFrameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      // Slow organic rotation
      group.rotation.y = elapsedTime * 0.15;
      particleMesh.rotation.y = elapsedTime * 0.18;
      particleMesh.rotation.x = Math.sin(elapsedTime * 0.2) * 0.1;

      // Subtle breathing float effect
      group.position.y = Math.sin(elapsedTime * 0.8) * 0.06;

      // Mouse follow damping
      group.rotation.x += (targetY - group.rotation.x) * 0.05;
      group.rotation.y += (targetX - group.rotation.y) * 0.05;

      renderer.render(scene, camera);
    };
    animate();

    // Resize handling
    const handleResize = () => {
      if (!container) return;
      const newWidth = container.clientWidth;
      const newHeight = container.clientHeight;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animationFrameId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
      sphereGeo.dispose();
      sphereMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full relative" />;
}

