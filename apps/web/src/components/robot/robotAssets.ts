import type { RobotExpression } from "../../context/FinancialContextProvider";

export type RobotSpriteKey =
  | RobotExpression
  | "peeking-left"
  | "front-right"
  | "listening"
  | "speaking"
  | "confused"
  | "sad"
  | "angry"
  | "sleepy"
  | "celebrating"
  | "heart-eyes"
  | "star-eyes"
  | "heart-hands"
  | "waving"
  | "dancing"
  | "dancing-1"
  | "running"
  | "walking"
  | "cheering"
  | "hiding"
  | "greeting"
  | "thinking-pose";

const V2 = "/assets/robot/finora-v2";

export const ROBOT_SPRITE_MAP: Record<
  RobotSpriteKey,
  { src: string; label: string; isFullBody: boolean }
> = {
  "peeking-left": {
    src: "/assets/robot/peeking-left.png",
    label: "Peeking",
    isFullBody: true,
  },
  idle: { src: `${V2}/turnaround/front.png`, label: "Ready", isFullBody: true },
  happy: { src: `${V2}/expressions/happy.png`, label: "Happy", isFullBody: false },
  excited: { src: `${V2}/expressions/excited.png`, label: "Excited", isFullBody: false },
  thinking: { src: `${V2}/expressions/thinking.png`, label: "Thinking", isFullBody: true },
  surprised: { src: `${V2}/expressions/surprised.png`, label: "Alert", isFullBody: false },
  winking: { src: `${V2}/expressions/winking.png`, label: "Friendly", isFullBody: false },
  listening: { src: `${V2}/expressions/listening.png`, label: "Listening", isFullBody: false },
  speaking: { src: `${V2}/expressions/speaking.png`, label: "Speaking", isFullBody: false },
  confused: { src: `${V2}/expressions/confused.png`, label: "Confused", isFullBody: true },
  sad: { src: `${V2}/expressions/sad.png`, label: "Sad", isFullBody: false },
  angry: { src: `${V2}/expressions/angry.png`, label: "Angry", isFullBody: false },
  sleepy: { src: `${V2}/expressions/sleepy.png`, label: "Sleepy", isFullBody: false },
  celebrating: { src: `${V2}/actions/celebrating.png`, label: "Celebrating", isFullBody: true },
  "heart-eyes": { src: `${V2}/expressions/heart-eyes.png`, label: "Delighted", isFullBody: false },
  "star-eyes": { src: `${V2}/expressions/star-eyes.png`, label: "Inspired", isFullBody: false },
  "thumbs-up": { src: `${V2}/gestures/thumbs-up.png`, label: "Approved", isFullBody: false },
  pointing: { src: `${V2}/gestures/pointing.png`, label: "Guiding", isFullBody: false },
  victory: { src: `${V2}/gestures/victory.png`, label: "Victory", isFullBody: true },
  presenting: { src: `${V2}/gestures/presenting.png`, label: "Presenting", isFullBody: true },
  waving: { src: `${V2}/gestures/waving.png`, label: "Waving", isFullBody: false },
  "heart-hands": { src: `${V2}/gestures/heart-hands.png`, label: "Thankful", isFullBody: false },
  dancing: { src: `${V2}/actions/dancing.png`, label: "Dancing", isFullBody: true },
  "dancing-1": { src: `${V2}/actions/dancing-1.png`, label: "Dancing", isFullBody: true },
  running: { src: `${V2}/actions/running.png`, label: "Running", isFullBody: true },
  walking: { src: `${V2}/actions/walking.png`, label: "Walking", isFullBody: true },
  cheering: { src: `${V2}/actions/cheering.png`, label: "Cheering", isFullBody: true },
  hiding: { src: `${V2}/actions/hiding.png`, label: "Hiding", isFullBody: true },
  greeting: { src: `${V2}/actions/greeting.png`, label: "Greeting", isFullBody: true },
  "thinking-pose": { src: `${V2}/actions/thinking-pose.png`, label: "Thinking", isFullBody: false },
  "front-right": { src: `${V2}/turnaround/front-right.png`, label: "Peeking", isFullBody: true },
};

export const TURNAROUND_SPRITES: Record<number, string> = {
  0: `${V2}/turnaround/front.png`,
  45: `${V2}/turnaround/front-right.png`,
  90: `${V2}/turnaround/right-profile.png`,
  135: `${V2}/turnaround/back-right.png`,
  180: `${V2}/turnaround/back.png`,
  225: `${V2}/turnaround/back-left.png`,
  270: `${V2}/turnaround/left-profile.png`,
  315: `${V2}/turnaround/front-left.png`,
};

export const DANCE_SEQUENCE = [
  `${V2}/actions/dancing-1.png`,
  `${V2}/actions/dancing.png`,
  `${V2}/actions/cheering.png`,
  `${V2}/gestures/victory.png`,
];

export const WALK_SEQUENCE = [
  `${V2}/actions/walking.png`,
  `${V2}/turnaround/front.png`,
  `${V2}/actions/running.png`,
];

export function getTurnaroundSprite(angle: number): string {
  return TURNAROUND_SPRITES[angle] ?? ROBOT_SPRITE_MAP.idle.src;
}
