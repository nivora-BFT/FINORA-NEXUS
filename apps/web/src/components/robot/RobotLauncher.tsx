interface RobotLauncherProps {
  onRestore: () => void;
}

export function RobotLauncher({ onRestore }: RobotLauncherProps) {
  return (
    <button
      type="button"
      onClick={onRestore}
      aria-label="Show Finora AI Companion"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 z-40 inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold text-white border shadow-xl transition-transform hover:scale-105"
      style={{
        background: "linear-gradient(135deg, #06112F 0%, #0757C8 100%)",
        borderColor: "rgba(0, 201, 245, 0.45)",
        boxShadow: "0 10px 28px rgba(6, 17, 47, 0.45)",
      }}
    >
      <span className="h-6 w-6 rounded-full bg-[#071B49]/85 border border-[#00C9F5]/40 p-0.5 flex items-center justify-center overflow-hidden">
        <img
          src="/assets/robot/finora-v2/expressions/happy.png"
          alt="Finora AI"
          className="h-full w-full object-contain"
        />
      </span>
      <span>Finora AI</span>
    </button>
  );
}
