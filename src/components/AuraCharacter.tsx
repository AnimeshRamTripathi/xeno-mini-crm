"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface AuraCharacterProps {
  onClick: () => void;
  isOpen: boolean;
}

const BUBBLE_TEXTS = [
  "Need help? ✦",
  "Ask Aura ✦",
  "Create customer segments instantly ✦",
  "Get campaign recommendations ✦"
];

export default function AuraCharacter({ onClick, isOpen }: AuraCharacterProps) {
  const [bubbleIdx, setBubbleIdx] = useState(0);
  const [showBubble, setShowBubble] = useState(true);

  useEffect(() => {
    const textTimer = setInterval(() => {
      setShowBubble(false);
      setTimeout(() => {
        setBubbleIdx((prev) => (prev + 1) % BUBBLE_TEXTS.length);
        setShowBubble(true);
      }, 500);
    }, 4500);

    return () => clearInterval(textTimer);
  }, []);

  if (isOpen) return null;

  return (
    <div 
      style={{
        position: "fixed",
        bottom: "24px",
        right: "24px",
        zIndex: 900,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: "12px",
        pointerEvents: "auto",
        cursor: "pointer"
      }}
    >
      <style>{`
        @keyframes auraFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        @keyframes auraBlink {
          0%, 90%, 100% { transform: scaleY(1); }
          95% { transform: scaleY(0.08); }
        }
        @keyframes auraWave {
          0%, 85%, 100% { transform: rotate(0deg); }
          88%, 94% { transform: rotate(16deg); }
          91%, 97% { transform: rotate(-6deg); }
        }
        .aura-floating {
          animation: auraFloat 4s ease-in-out infinite;
        }
        .aura-eye {
          animation: auraBlink 3s ease-in-out infinite;
          transform-origin: center;
        }
        .aura-hand {
          animation: auraWave 15s ease-in-out infinite;
          transform-origin: 52px 52px;
        }
      `}</style>

      {/* Speech Bubble */}
      <AnimatePresence>
        {showBubble && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
            style={{
              background: "rgba(8, 20, 24, 0.95)",
              backdropFilter: "blur(12px)",
              border: "1px solid rgba(0, 196, 180, 0.35)",
              borderRadius: "16px",
              borderBottomRightRadius: "4px",
              padding: "10px 16px",
              boxShadow: "0 8px 30px rgba(0, 196, 180, 0.12), 0 0 15px rgba(0, 196, 180, 0.05)",
              color: "#fff",
              fontSize: "0.825rem",
              fontWeight: 500,
              maxWidth: "240px",
              textAlign: "center",
              lineHeight: 1.35
            }}
          >
            {BUBBLE_TEXTS[bubbleIdx]}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Aura Avatar */}
      <motion.div
        className="aura-floating"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.97 }}
        onClick={onClick}
        style={{
          width: "84px",
          height: "84px",
          borderRadius: "50%",
          background: "linear-gradient(135deg, #0e1e24 0%, #03080a 100%)",
          border: "2px solid #00c4b4",
          boxShadow: "0 0 25px rgba(0, 196, 180, 0.25), inset 0 0 15px rgba(0, 196, 180, 0.15)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative"
        }}
      >
        {/* Glow halo */}
        <div 
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            borderRadius: "50%",
            border: "1px solid rgba(0, 196, 180, 0.3)",
            animation: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
            pointerEvents: "none"
          }}
        />

        {/* Vector SVG Character */}
        <svg 
          width="74" 
          height="74" 
          viewBox="0 0 80 80" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
          style={{ overflow: "visible" }}
        >
          <defs>
            <linearGradient id="hairGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4f46e5" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
            <linearGradient id="skinGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffeedd" />
              <stop offset="100%" stopColor="#ffd2b2" />
            </linearGradient>
            <linearGradient id="suitGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#312e81" />
            </linearGradient>
            <linearGradient id="shirtGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
          </defs>

          {/* Background grid */}
          <circle cx="40" cy="40" r="36" fill="rgba(6, 182, 212, 0.04)" />
          <path d="M15 40h50M40 15v50" stroke="rgba(6, 182, 212, 0.08)" strokeWidth="0.5" />

          {/* Torso / Suit */}
          <path d="M22 68c2-12 8-16 18-16s16 4 18 16H22Z" fill="url(#suitGrad)" />

          {/* Left Arm/Hand pointing left (guiding to the trigger) */}
          <g>
            {/* Sleeve pointing left */}
            <path d="M22 56l-8-2 1-3 7 2v3Z" fill="url(#suitGrad)" />
            {/* Hand pointing */}
            <path d="M14 53c-1-1-2-2-1-3s2 0 2 1l1 1-2 1Z" fill="url(#skinGrad)" />
            {/* Pointer finger pointing left */}
            <path d="M12 50H2" stroke="#ffd2b2" strokeWidth="1.5" strokeLinecap="round" />
          </g>
          
          {/* Inner Shirt */}
          <path d="M36 52l4 10 4-10Z" fill="url(#shirtGrad)" />
          
          {/* Neck */}
          <rect x="37" y="44" width="6" height="10" rx="2" fill="url(#skinGrad)" />

          {/* Face */}
          <circle cx="40" cy="35" r="13" fill="url(#skinGrad)" />

          {/* Hair back layer */}
          <path d="M25 35c0-12 7-18 15-18s15 6 15 18v8c0 2-2 4-4 4s-4-2-4-4v-4H32v4c0 2-2 4-4 4s-3-2-3-4v-8Z" fill="url(#hairGrad)" />
          
          {/* Hair Front Bangs */}
          <path d="M26 31c2-6 8-8 14-8s12 2 14 8c-3-2-8-3-14-3s-11 1-14 3Z" fill="url(#hairGrad)" stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" />

          {/* Eyes (Blinking Animation) */}
          <g className="aura-eye">
            <circle cx="36" cy="33" r="1.5" fill="#1e293b" />
            <circle cx="44" cy="33" r="1.5" fill="#1e293b" />
            <circle cx="36.5" cy="32.5" r="0.5" fill="#fff" />
            <circle cx="44.5" cy="32.5" r="0.5" fill="#fff" />
          </g>

          {/* Smile */}
          <path d="M37 37.5c1.5 1.5 4.5 1.5 6 0" stroke="#b45309" strokeWidth="1.2" strokeLinecap="round" />
          
          {/* Cheeks blush */}
          <circle cx="33" cy="36" r="1" fill="#f43f5e" opacity="0.3" />
          <circle cx="47" cy="36" r="1" fill="#f43f5e" opacity="0.3" />

          {/* Right Arm/Hand (Waving Animation) */}
          <g className="aura-hand">
            {/* Sleeve */}
            <path d="M54 52c2-2 6-6 8-10l4 2-8 10-4-2Z" fill="url(#suitGrad)" />
            {/* Hand */}
            <path d="M66 41c1-1 2-3 1-4s-2-2-3-1l-3 3 5 2Z" fill="url(#skinGrad)" />
            {/* Fingers / Wave lines */}
            <path d="M68 35c1-1 2-1 3-1M69 38c1 0 2 0 3-1" stroke="#2af5d5" strokeWidth="0.8" strokeLinecap="round" />
          </g>
        </svg>
      </motion.div>
    </div>
  );
}
