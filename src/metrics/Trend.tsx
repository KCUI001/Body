import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { C } from '../ui';
import type { series } from './model';

type Points = ReturnType<typeof series>;

// Leave a gap wherever two measurements aren't on consecutive dates.
function runs(points: Points) {
  const groups: { i: number; value: number }[][] = [];
  points.forEach(({ value }, i) => {
    if (value == null) return;
    if (points[i - 1]?.value == null) groups.push([]);
    groups[groups.length - 1].push({ i, value });
  });
  return groups;
}

const bottom = 148;
const yStep = 32;

export default function Trend({
  points,
  active,
  onSelect,
}: {
  points: Points;
  active: number;
  onSelect: (i: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const fontScale = Math.min(useWindowDimensions().fontScale, 2);
  const values = points.map((p) => p.value).filter((n): n is number => n !== undefined);
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].find((d) => d * 3 >= max - min) ?? 200;
  const low = Math.max(0, Math.floor(((min + max) / 2 - step * 2) * 10) / 10);
  const last = points.length - 1;
  // Reserve room for the largest tick and drop the middle date before labels collide.
  const axis = Math.ceil(48 * fontScale);
  const dateWidth = Math.ceil(46 * fontScale);
  const dateTicks = width - axis > dateWidth * 4 ? [0, Math.floor(last / 2), last] : [0, last];
  const dx = Math.max(0, (width - axis - 12) / last);
  const x = (i: number) => axis + dx * i;
  const y = (n: number) => bottom - ((n - low) * yStep) / step;
  const setIndex = (i: number) => onSelect(Math.max(0, Math.min(last, i)));

  return (
    <Pressable
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onPress={({ nativeEvent }) => {
        // RN Web delivers a click event while native platforms use touch coordinates.
        const px = 'offsetX' in nativeEvent ? Number(nativeEvent.offsetX) : nativeEvent.locationX;
        if (Number.isFinite(px) && dx > 0) setIndex(Math.round((px - axis) / dx));
      }}
      accessibilityRole="adjustable"
      accessibilityLabel="按日期查看测量值"
      accessibilityValue={{
        min: 0,
        max: last,
        now: active,
        text: points[active].date + '，' + (points[active].value ?? '无记录'),
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => setIndex(active + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
    >
      <View pointerEvents="none" style={{ height: 174 + 20 * fontScale }}>
        {dx > 0 && (
          <>
            <Svg width={width} height={170}>
              <Defs>
                <LinearGradient id="bodyTrend" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={C.blue} stopOpacity={0.16} />
                  <Stop offset="1" stopColor={C.blue} stopOpacity={0.01} />
                </LinearGradient>
              </Defs>
              {[0, 1, 2, 3, 4].map((i) => (
                <Line
                  key={i}
                  x1={axis}
                  x2={x(last)}
                  y1={bottom - i * yStep}
                  y2={bottom - i * yStep}
                  stroke={C.line}
                  strokeDasharray="4 4"
                />
              ))}
              {runs(points).map((group) => {
                if (group.length === 1) return null;
                const path = 'M' + group.map((p) => x(p.i) + ',' + y(p.value)).join(' L');
                const area =
                  path +
                  ' L' +
                  x(group[group.length - 1].i) +
                  ',' +
                  bottom +
                  ' L' +
                  x(group[0].i) +
                  ',' +
                  bottom +
                  ' Z';
                return (
                  <React.Fragment key={group[0].i}>
                    <Path d={area} fill="url(#bodyTrend)" />
                    <Path d={path} stroke={C.blue} strokeWidth={2.5} strokeLinejoin="round" fill="none" />
                  </React.Fragment>
                );
              })}
              <Line x1={x(active)} x2={x(active)} y1={12} y2={160} stroke={C.blue} strokeDasharray="3 3" />
              {points.map(({ value }, i) =>
                value === undefined ? (
                  <Line key={i} x1={x(i)} x2={x(i)} y1={157} y2={162} stroke="#A8B5CA" strokeWidth={2} />
                ) : (
                  <Circle
                    key={i}
                    cx={x(i)}
                    cy={y(value)}
                    r={active === i ? 6 : Math.min(3.6, dx / 2)}
                    fill={C.blue}
                    stroke="white"
                    strokeWidth={active === i ? 2 : dx < 6 ? 0 : 1.2}
                  />
                ),
              )}
            </Svg>
            {[0, 2, 4].map((i) => (
              <Text
                key={i}
                maxFontSizeMultiplier={2}
                style={[s.tick, { top: bottom - i * yStep - 10 * fontScale }]}
              >
                {Number((low + i * step).toFixed(1))}
              </Text>
            ))}
            {dateTicks.map((i) => (
              <Text
                key={i}
                maxFontSizeMultiplier={2}
                style={[
                  s.tick,
                  {
                    top: 170,
                    width: dateWidth,
                    textAlign: 'center',
                    left: Math.min(x(i) - dateWidth / 2, width - dateWidth),
                  },
                ]}
              >
                {points[i].date.slice(5).replace('-', '/')}
              </Text>
            ))}
          </>
        )}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tick: { position: 'absolute', color: C.muted, fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
});
