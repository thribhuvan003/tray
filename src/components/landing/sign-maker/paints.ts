export type Paint = {
  id: string;
  name: string;
  board: string;
  letter: string;
  shine: string;
  shade: string;
  petal: string;
  dot: string;
};

export const PAINTS: Paint[] = [
  {
    id: "peacock",
    name: "Peacock",
    board: "#0a4a5e",
    letter: "#f5a800",
    shine: "#ffe29b",
    shade: "#a81c13",
    petal: "#f6faf8",
    dot: "#f5a800",
  },
  {
    id: "red",
    name: "Red",
    board: "#b4231a",
    letter: "#f6faf8",
    shine: "#ffffff",
    shade: "#0a242d",
    petal: "#f5a800",
    dot: "#f6faf8",
  },
  {
    id: "white",
    name: "White",
    board: "#f6faf8",
    letter: "#c9251b",
    shine: "#f58d79",
    shade: "#0a4a5e",
    petal: "#1b7045",
    dot: "#c9251b",
  },
  {
    id: "green",
    name: "Green",
    board: "#1b7045",
    letter: "#ffd257",
    shine: "#fff3cf",
    shade: "#06323f",
    petal: "#ffd257",
    dot: "#f6faf8",
  },
];
