import { useState, useEffect, useCallback } from 'react';
import { getEcuadorDateTime, EcuadorDateTime } from '../utils/ecuadorTime';

export type SimulationMode = 'real' | 'sim_after_17' | 'sim_pending' | 'sim_reset_0001' | 'sim_first_of_month';

export interface UseEcuadorClockResult {
  ecuadorTime: EcuadorDateTime;
  simulationMode: SimulationMode;
  setSimulationMode: (mode: SimulationMode) => void;
  isSimulating: boolean;
  refresh: () => void;
}

export function useEcuadorClock(): UseEcuadorClockResult {
  const [simulationMode, setSimulationMode] = useState<SimulationMode>('real');
  const [now, setNow] = useState<Date>(() => new Date());

  const refresh = useCallback(() => {
    setNow(new Date());
  }, []);

  // Update clock every 10 seconds for real-time reactivity
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 10000);

    const handleFocus = () => {
      setNow(new Date());
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Calculate base Ecuador datetime
  const realEcuadorTime = getEcuadorDateTime(now);

  // If simulating, adjust the effective time while keeping date
  let effectiveEcuadorTime = realEcuadorTime;

  if (simulationMode === 'sim_after_17') {
    // 17:05 (post-corte de las 17:01 -> activa "Cero ventas" en días hábiles)
    effectiveEcuadorTime = {
      ...realEcuadorTime,
      hours: 17,
      minutes: 5,
      seconds: 0,
      timeStr: '17:05',
      secondsStr: '17:05:00',
      totalMinutes: 17 * 60 + 5,
      formattedTime12: '05:05:00 PM',
    };
  } else if (simulationMode === 'sim_pending') {
    // 10:30 (horario matutino ordinario -> activa "Pendiente" para quienes no registran)
    effectiveEcuadorTime = {
      ...realEcuadorTime,
      hours: 10,
      minutes: 30,
      seconds: 0,
      timeStr: '10:30',
      secondsStr: '10:30:00',
      totalMinutes: 10 * 60 + 30,
      formattedTime12: '10:30:00 AM',
    };
  } else if (simulationMode === 'sim_reset_0001') {
    // 00:02 (inicio de nuevo día -> reinicio para todos a "Pendiente")
    effectiveEcuadorTime = {
      ...realEcuadorTime,
      hours: 0,
      minutes: 2,
      seconds: 0,
      timeStr: '00:02',
      secondsStr: '00:02:00',
      totalMinutes: 2,
      formattedTime12: '12:02:00 AM',
    };
  } else if (simulationMode === 'sim_first_of_month') {
    // 1ro de Mes a las 08:35 AM (Encerado total de ratio de conversión y tendencia de ventas)
    effectiveEcuadorTime = {
      ...realEcuadorTime,
      day: 1,
      hours: 8,
      minutes: 35,
      seconds: 0,
      timeStr: '08:35',
      secondsStr: '08:35:00',
      totalMinutes: 8 * 60 + 35,
      dateStr: `${realEcuadorTime.year}-${String(realEcuadorTime.month).padStart(2, '0')}-01`,
      formattedTime12: '08:35:00 AM',
    };
  }

  return {
    ecuadorTime: effectiveEcuadorTime,
    simulationMode,
    setSimulationMode,
    isSimulating: simulationMode !== 'real',
    refresh,
  };
}
