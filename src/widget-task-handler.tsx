import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { NextTrainWidget, type CountdownWidgetState } from './NextTrainWidget';
import { isPublishedBgServiceDateValid, serviceDateKey } from './data';

export const WIDGET_STORAGE_KEY = 'srbijavoz-countdown-widget';

function parseState(raw: string | null): CountdownWidgetState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CountdownWidgetState>;
    if (typeof value.trainNumber !== 'number' || typeof value.route !== 'string' || typeof value.departureAt !== 'number') return null;
    return {
      trainNumber: value.trainNumber,
      route: value.route,
      departureAt: value.departureAt,
      delayMin: typeof value.delayMin === 'number' ? value.delayMin : 0,
      ...(typeof value.platform === 'number' ? { platform: value.platform } : {}),
    };
  } catch {
    return null;
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== 'NextTrain') return;
  if (props.widgetAction === 'WIDGET_DELETED') return;
  const cachedState = parseState(await AsyncStorage.getItem(WIDGET_STORAGE_KEY));
  const departureDate = cachedState ? new Date(cachedState.departureAt) : null;
  const state = cachedState && departureDate && isPublishedBgServiceDateValid(serviceDateKey(0, departureDate)) ? cachedState : null;
  props.renderWidget(<NextTrainWidget state={state} />);
}
