import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C, figures, row } from '../ui';

export function Brand({ size = 36 }: { size?: number }) {
  return (
    <View style={[row, { gap: 8 }]}>
      <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <Path
          fill={C.blue}
          d="M10 3H27C38 3 40 14 32 19C40 25 33 37 22 37H2L7 17H16L13 30H22C27 30 28 23.5 23 23.5H17L18.6 17H24C29 17 30.3 10.4 25 10.4H8.2Z"
        />
        <Path fill="#79AFFD" d="M1 12.2H17.4L16.6 15.6H5Z" />
      </Svg>
      <Text style={[figures, { fontSize: size * 0.8, letterSpacing: -1 }]}>Body</Text>
    </View>
  );
}
