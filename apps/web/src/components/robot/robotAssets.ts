import type { RobotExpression } from "../../context/FinancialContextProvider";

export const ROBOT_SPRITE_MAP: Record<
  RobotExpression,
  { src: string; label: string; isFullBody: boolean }
> = {
  idle: { src: "/assets/robot/front.png", label: "Ready", isFullBody: true },
  happy: { src: "/assets/robot/front.png", label: "Happy", isFullBody: true },
  excited: { src: "/assets/robot/excited.png", label: "Excited", isFullBody: false },
  thinking: { src: "/assets/robot/thinking.png", label: "Thinking", isFullBody: false },
  surprised: { src: "/assets/robot/surprised.png", label: "Alert", isFullBody: false },
  winking: { src: "/assets/robot/winking.png", label: "Friendly", isFullBody: false },
  "thumbs-up": { src: "/assets/robot/thumbs-up.png", label: "Approved", isFullBody: true },
  pointing: { src: "/assets/robot/pointing.png", label: "Guiding", isFullBody: true },
  victory: { src: "/assets/robot/victory.png", label: "Goal On Track", isFullBody: true },
  presenting: { src: "/assets/robot/presenting.png", label: "Explaining", isFullBody: true },
};
