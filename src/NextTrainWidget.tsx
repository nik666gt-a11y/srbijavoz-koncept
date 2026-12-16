'use no memo';
import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export type CountdownWidgetState = {
  trainNumber: number;
  route: string;
  departureAt: number;
  delayMin: number;
  platform?: number;
};

export function NextTrainWidget({ state }: { state: CountdownWidgetState | null }) {
  const remaining = state ? Math.max(0, Math.ceil((state.departureAt + state.delayMin * 60_000 - Date.now()) / 60_000)) : null;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="SrbijaVoz countdown widget"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        padding: 14,
        backgroundColor: '#F3F0E8',
        borderRadius: 18,
        justifyContent: 'space-between',
        alignItems: 'flex-start',
      }}
    >
      <TextWidget text="SRBIJAVOZ · SLEDEĆI VOZ" style={{ fontSize: 10, fontWeight: '700', color: '#5B6781' }} />
      {state ? (
        <>
          <TextWidget text={state.route} style={{ fontSize: 14, fontWeight: '700', color: '#0E2142' }} />
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <TextWidget text={`Voz ${state.trainNumber}${state.platform ? ` · peron ${state.platform}` : ''}`} style={{ fontSize: 11, color: '#5B6781' }} />
            <TextWidget text={remaining === 0 ? 'sada' : `za ${remaining} min`} style={{ fontSize: 22, fontWeight: '700', color: '#D6382E' }} />
          </FlexWidget>
        </>
      ) : (
        <TextWidget text="Otvorite aplikaciju i izaberite stanicu" style={{ fontSize: 13, color: '#0E2142' }} />
      )}
    </FlexWidget>
  );
}
