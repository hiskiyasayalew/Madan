"use client";

import { useEffect, useState, ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { useLoading } from "../LoadingContext";

const PRELOADER_KEY = "madan-preloader-completed";

export default function Preloader({
children,
}: {
children: ReactNode;
}) {
const { isAssetLoaded, setAssetLoaded } = useLoading();

const [hasCheckedSession, setHasCheckedSession] = useState(false);
const [showPreloader, setShowPreloader] = useState(false);

// Decide whether this browser tab has already completed the initial preloader.
useEffect(() => {
const alreadyCompleted =
sessionStorage.getItem(PRELOADER_KEY) === "true";

if (!alreadyCompleted) {
  setShowPreloader(true);
}

setHasCheckedSession(true);

}, []);

// Run the original loading behavior only on the first visit in this tab.
useEffect(() => {
if (!hasCheckedSession || !showPreloader) return;

let completed = false;

const finishPreloader = () => {
  if (completed) return;

  completed = true;

  sessionStorage.setItem(PRELOADER_KEY, "true");
  setAssetLoaded(true);
  setShowPreloader(false);
};

// Always remove the preloader after a maximum of 4 seconds.
const forceOpen = window.setTimeout(finishPreloader, 4000);

// If assets load naturally, preserve the original 2-second branding time.
let minimumTimer: number | undefined;

if (isAssetLoaded) {
  minimumTimer = window.setTimeout(finishPreloader, 2000);
}

return () => {
  window.clearTimeout(forceOpen);

  if (minimumTimer !== undefined) {
    window.clearTimeout(minimumTimer);
  }
};

}, [hasCheckedSession, showPreloader, isAssetLoaded, setAssetLoaded]);

return (
<>
<AnimatePresence mode="wait">
{hasCheckedSession && showPreloader && (
<motion.div
key="preloader"
initial={{ opacity: 1 }}
animate={{ opacity: 1 }}
exit={{ opacity: 0 }}
transition={{ duration: 1.2, ease: "easeInOut" }}
className="fixed inset-0 z-[99999] bg-black flex items-center justify-center"
>
{/* Logo */}
<motion.div
initial={{ opacity: 0, scale: 0.96 }}
animate={{ opacity: 1, scale: 1 }}
transition={{
duration: 1.2,
ease: "easeOut",
delay: 0.2,
}}
className="relative w-20 h-20"
>
<Image              src="/MADAN-White.png"              alt="Logo"              fill              priority              className="object-contain"            />
</motion.div>

        {/* Sound text */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          transition={{ duration: 1 }}
          className="absolute bottom-10 left-0 w-full text-center"
        >
          <p className="text-[10px] md:text-[11px] uppercase tracking-[0.3em] text-white/80 font-light">
            Sound on for best experience
          </p>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>

  <motion.div
    initial={{ opacity: 0 }}
    animate={{
      opacity: hasCheckedSession && !showPreloader ? 1 : 0,
    }}
    transition={{ duration: 1, ease: "easeInOut" }}
    className="bg-black min-h-screen"
  >
    {children}
  </motion.div>
</>

);
}