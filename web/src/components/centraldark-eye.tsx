import { useEffect, useState } from "react";

// Geometria ROV e movimento derivados do owner oficial CentralDark, sem redesenho.
// Fonte: ServerVpss/CentralDark@main: CentralDark-Core/apps/modulos/centraldark-halo-main/src/components/BridgePanel.jsx
// Blob: 6a53949a1c973dc3b41a407ab7bfe74f9c30c129. Este componente substitui a geometria local MarcaROV.
// A animacao e decorativa; nao indica conexao, saude ou autorizacao.
// Moldura compartilhada com o Agente Remoto: uma apresentacao compacta para todos os consumidores Web.
export function CentralDarkEyeFrame() {
  return <span className="cd-eye-frame" aria-hidden="true"><CentralDarkEye /></span>;
}

export function CentralDarkEye({ size = 25, animated = false }: { size?: number; animated?: boolean } = {}) {
  const [blink, setBlink] = useState(false);
  const [gaze, setGaze] = useState(0);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!animated) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let blinkTimer: number | undefined, openTimer: number | undefined, gazeTimer: number | undefined, focusTimer: number | undefined, returnTimer: number | undefined;
    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(() => {
        setBlink(true);
        openTimer = window.setTimeout(() => {
          setBlink(false);
          scheduleBlink();
        }, 180);
      }, 4500 + Math.random() * 6500);
    };
    const scheduleGaze = () => {
      gazeTimer = window.setTimeout(() => {
        setFocused(false);
        setGaze(Math.random() < 0.5 ? -0.8 : 0.8);
        focusTimer = window.setTimeout(() => setFocused(true), 800);
        returnTimer = window.setTimeout(() => setGaze(0), 1400 + Math.random() * 800);
        scheduleGaze();
      }, 3000 + Math.random() * 5000);
    };
    const updateMotion = () => {
      window.clearTimeout(blinkTimer);
      window.clearTimeout(openTimer);
      window.clearTimeout(gazeTimer);
      window.clearTimeout(focusTimer);
      window.clearTimeout(returnTimer);
      setFocused(false);
      setBlink(false);
      setGaze(0);
      if (!motion.matches) {
        scheduleBlink();
        scheduleGaze();
      }
    };
    updateMotion();
    motion.addEventListener("change", updateMotion);
    return () => {
      motion.removeEventListener("change", updateMotion);
      window.clearTimeout(blinkTimer);
      window.clearTimeout(openTimer);
      window.clearTimeout(gazeTimer);
      window.clearTimeout(focusTimer);
      window.clearTimeout(returnTimer);
    };
  }, [animated]);

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none"
      stroke="currentColor" strokeWidth="1.2" focusable="false" aria-hidden="true">
      <circle cx="16" cy="16" r="12" />
      <g style={{ transformOrigin: "16px 16px", transform: blink ? "scaleY(0.08)" : "scaleY(1)", transition: "transform 90ms ease-in-out" }}>
        <path d="M5.5 16c5.5-7 15.5-7 21 0-5.5 7-15.5 7-21 0Z" />
        <circle cx="16" cy="16" r={focused ? 3.45 : 3.7} style={{ transform: `translateX(${gaze}px)`, transition: "transform 700ms ease-in-out, r 450ms ease-in-out" }} />
      </g>
      <path d="M16 1v4m0 22v4M1 16h4m22 0h4" />
    </svg>
  );
}
