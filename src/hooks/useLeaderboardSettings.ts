"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchProfile, isLeaderboardConfigured } from "@/lib/leaderboard/client";
import {
  DEFAULT_LEADERBOARD_SETTINGS,
  loadLeaderboardSettings,
  saveNickname as persistNickname,
} from "@/lib/leaderboard/settings";
import type { LeaderboardProfile } from "@/lib/leaderboard/types";

export interface UseLeaderboardSettings {
  nickname: string;
  deviceId: string;
  /** true se il profilo ha un'email collegata, quindi si può recuperare. */
  emailLinked: boolean;
  setNickname: (nickname: string) => void;
  /** Allinea il dispositivo al profilo restituito dal server. */
  applyProfile: (profile: LeaderboardProfile) => void;
}

/** Stesso schema di `useBackgroundMusic`: lettura di localStorage in un mount effect (non un
 * lazy initializer di useState) per evitare un hydration mismatch SSR/client. */
export function useLeaderboardSettings(): UseLeaderboardSettings {
  const [nickname, setNicknameState] = useState(DEFAULT_LEADERBOARD_SETTINGS.nickname);
  const [deviceId, setDeviceId] = useState(DEFAULT_LEADERBOARD_SETTINGS.deviceId);
  const [emailLinked, setEmailLinked] = useState(false);
  const editedRef = useRef(false);

  useEffect(() => {
    const settings = loadLeaderboardSettings();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage non esiste in SSR
    setNicknameState(settings.nickname);
    setDeviceId(settings.deviceId);
    if (!isLeaderboardConfigured()) return;

    // Il nickname può essere cambiato su un altro dispositivo dello stesso profilo: vale quello del
    // server, a meno che qui non si stia già scrivendo.
    fetchProfile(settings.deviceId).then((result) => {
      if (!result.ok || !result.value) return;
      setEmailLinked(result.value.emailLinked);
      if (editedRef.current) return;
      setNicknameState(result.value.nickname);
      persistNickname(result.value.nickname);
    });
  }, []);

  const setNickname = useCallback((next: string) => {
    editedRef.current = true;
    setNicknameState(next);
    persistNickname(next);
  }, []);

  const applyProfile = useCallback((profile: LeaderboardProfile) => {
    setNicknameState(profile.nickname);
    persistNickname(profile.nickname);
    setEmailLinked(profile.emailLinked);
  }, []);

  return { nickname, deviceId, emailLinked, setNickname, applyProfile };
}
