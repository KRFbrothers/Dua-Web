import { useEffect, useState } from "react";
import { onWakingChange } from "../api/client";

/** true jab koi request 2 second se zyada ruki ho (Cloud Run jaag raha hai). */
export function useWaking(): boolean {
  const [waking, setWaking] = useState(false);
  useEffect(() => onWakingChange(setWaking), []);
  return waking;
}
