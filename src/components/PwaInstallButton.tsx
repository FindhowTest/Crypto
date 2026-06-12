import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches ||
    ("standalone" in window.navigator && Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone));
}

export function PwaInstallButton() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) {
    return <span className="hidden sm:inline-flex text-[10px] uppercase tracking-widest text-emerald-300">APP MODE</span>;
  }

  const isiOS = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <button
      type="button"
      onClick={async () => {
        if (promptEvent) {
          await promptEvent.prompt();
          await promptEvent.userChoice.catch(() => null);
          setPromptEvent(null);
          return;
        }
        alert(isiOS ? "iPhone：請點 Safari 分享按鈕 → 加入主畫面。" : "請使用瀏覽器選單中的「安裝應用程式」或「加入主畫面」。");
      }}
      className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-primary transition hover:bg-primary/20"
      title={isiOS ? "iPhone 請使用 Safari 分享 → 加入主畫面" : "Install Hunter AI as an app"}
    >
      Install App
    </button>
  );
}
