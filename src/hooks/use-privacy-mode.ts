"use client";
import { useState, useEffect } from "react";

export function usePrivacyMode() {
  const [privacy, setPrivacy] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setPrivacy(localStorage.getItem("atlas-privacy") === "1");
  }, []);

  const toggle = () => {
    setPrivacy((p) => {
      const next = !p;
      localStorage.setItem("atlas-privacy", next ? "1" : "0");
      return next;
    });
  };

  return { privacy: mounted ? privacy : false, toggle };
}
