import React from 'react';
import { Image, View } from 'react-native';
import type { Meal } from '../food/model';
export function Bowl({ meal, size = 48 }: { meal: Meal; size?: number }) {
  const i = ['早餐', '午餐', '晚餐', '加餐'].indexOf(meal);
  return (
    <View
      accessible={false}
      style={{ width: size, height: size, overflow: 'hidden', borderRadius: size / 2 }}
    >
      <Image
        accessible={false}
        source={require('../../assets/meals.jpg')}
        style={{ width: 2 * size, height: 2 * size, left: -(i % 2) * size, top: -Math.floor(i / 2) * size }}
      />
    </View>
  );
}
