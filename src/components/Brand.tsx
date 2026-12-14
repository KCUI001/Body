import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { C, figures, row } from '../ui';

export function Brand({ size = 36 }: { size?: number }) {
  return (
    <View style={[row, { gap: 8 }]}>
      <Svg width={size} height={size} viewBox="192 192 640 640" fill="none">
        <Circle cx="512" cy="512" r="320" fill="#D9F5EC" />
        <G stroke={C.ink} strokeWidth={17} strokeLinejoin="round" strokeLinecap="round">
          <Path
            fill="#FFFFFF"
            d="M252 568Q252 519 262 481Q363 287 512 345Q689 334 764 494Q772 529 772 568C772 701 662 762 512 762S252 701 252 568Z"
          />
          <Path fill="#27B89C" d="M648 390Q722 416 764 494Q747 410 689 355Z" />
          <Path
            fill="#27B89C"
            d="M262 481C294 360 386 286 512 286C566 286 588 302 618 300Q661 299 686 262C726 326 693 422 586 422C516 422 479 385 414 386Q322 387 262 481Z"
          />
          <Path strokeWidth={13} d="M313 380Q392 318 493 353C541 370 591 384 635 362" />
          <Path d="M471 589C490 613 533 613 553 589" />
        </G>
        <Ellipse cx="400" cy="536" rx="23" ry="27" fill={C.ink} />
        <Ellipse cx="624" cy="536" rx="23" ry="27" fill={C.ink} />
        <Circle cx="357" cy="602" r="32" fill="#FFA98F" />
        <Circle cx="667" cy="602" r="32" fill="#FFA98F" />
      </Svg>
      <Text style={[figures, { fontSize: size * 0.8, letterSpacing: -1 }]}>Body</Text>
    </View>
  );
}
