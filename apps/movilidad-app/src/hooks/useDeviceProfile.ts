"use client";

import { useEffect, useState } from "react";

export interface DeviceProfile {
  kind: "MOBILE" | "TABLET" | "DESKTOP";
  os: "IOS" | "ANDROID" | "DESKTOP";
  isTouch: boolean;
  isStandalone: boolean;
  width: number;
}

export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>({
    kind: "MOBILE",
    os: "DESKTOP",
    isTouch: false,
    isStandalone: false,
    width: 390,
  });

  useEffect(() => {
    const compute = () => {
      const w = window.innerWidth;
      const ua = navigator.userAgent.toLowerCase();
      const isIos =
        /iphone|ipad|ipod/.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const isAndroid = /android/.test(ua);
      const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;

      let kind: DeviceProfile["kind"] = "DESKTOP";
      if (w < 768) kind = "MOBILE";
      else if (w < 1024) kind = "TABLET";
      else kind = "DESKTOP";

      setProfile({
        kind,
        os: isIos ? "IOS" : isAndroid ? "ANDROID" : "DESKTOP",
        isTouch,
        isStandalone,
        width: w,
      });
    };

    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);

  return profile;
}
