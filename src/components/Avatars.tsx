import React from 'react';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import type { AvatarId } from '../types';
export { resolveAvatarId } from '../types';

export const avatarNames: Record<AvatarId, string> = {
  'mint-01': '薄荷发带',
  'sky-02': '雾蓝短发',
  'peach-03': '暖杏圆眼镜',
  'lavender-04': '淡紫卷发',
  'sage-05': '青绿侧分',
  'coral-06': '珊瑚丸子头',
  'sun-07': '奶黄圆眼镜',
  'aqua-08': '水青马尾',
};

const ink = '#18233B';
const portraits: Record<AvatarId, { paper: string; hair: string; fringe: string; back?: string }> = {
  'mint-01': {
    paper: '#D9F5EC',
    hair: '#73DFC4',
    fringe:
      'M30 51Q24 44 27 35Q21 33 22 26Q26 28 30 26Q28 22 31 17C38 22 47 12 60 20L59 15Q64 16 64 21Q68 19 70 21L67 24Q75 26 75 35L72 37L70 50L67 42H32Z',
  },
  'sky-02': {
    paper: '#E1EEFF',
    hair: '#83B8FD',
    fringe:
      'M29 49Q21 23 34 21C43 8 60 19 72 19L69 23Q77 29 71 49L67 36Q59 36 53 31L55 36Q44 35 38 28Q32 30 29 49Z',
  },
  'peach-03': {
    paper: '#FFEAD5',
    hair: '#FFB37F',
    back: 'M30 74Q12 71 20 48C24 32 24 14 49 14C73 14 73 34 80 52Q88 79 30 74Z',
    fringe: 'M29 40Q29 16 54 16Q71 18 71 41Q60 38 57 26Q48 38 29 40Z',
  },
  'lavender-04': {
    paper: '#EFE8FF',
    hair: '#BF9BFA',
    fringe:
      'M30 51Q21 54 23 43Q17 35 26 29Q26 15 40 19Q50 8 60 19Q73 15 74 29Q83 33 77 43Q81 51 70 52Q66 49 68 44Q63 42 64 38Q56 41 54 34Q49 41 41 36Q39 43 32 42Q33 48 30 51Z',
  },
  'sage-05': {
    paper: '#E3F5EA',
    hair: '#88CDAA',
    fringe:
      'M30 48Q23 33 29 25Q26 23 28 19C38 22 53 4 65 20Q79 22 71 48L68 37Q63 34 62 26Q48 33 34 30Q31 35 30 48Z',
  },
  'coral-06': {
    paper: '#FFE8E5',
    hair: '#FF9D92',
    back: 'M39 20C36 4 64 4 61 20Z',
    fringe: 'M30 51C17 7 83 7 70 51L68 42Q59 38 57 29Q49 40 31 42Z',
  },
  'sun-07': {
    paper: '#FFF4D6',
    hair: '#F3D48A',
    fringe: 'M29 48Q23 32 29 26Q37 10 63 20Q78 23 71 48L69 38Q63 34 62 28Q50 36 34 33Q31 35 29 48Z',
  },
  'aqua-08': {
    paper: '#DDF4F7',
    hair: '#68CED9',
    back: 'M57 22C63 10 82 15 81 40C80 54 78 63 88 66Q71 76 64 58Z',
    fringe: 'M29 50C19 10 78 6 71 50L69 43Q60 39 58 30Q49 41 31 42Z',
  },
};

export const Avatar = React.memo(function Avatar({ id, size }: { id: AvatarId; size: number }) {
  const { paper, hair, fringe, back } = portraits[id];
  const glasses = id === 'peach-03' || id === 'sun-07';
  const laugh = id === 'lavender-04' || id === 'aqua-08';
  return (
    <Svg
      width={size}
      height={size}
      style={{ flexShrink: 0 }}
      viewBox="0 0 100 100"
      accessible={false}
      testID={'avatar-' + id}
    >
      <Circle cx={50} cy={50} r={50} fill={paper} />
      <G stroke={ink} strokeWidth={1.55} strokeLinecap="round" strokeLinejoin="round" fill="white">
        {back && <Path d={back} fill={hair} />}
        <Path d="M43 71Q44 81 40 82Q47 94 60 82Q56 81 57 71Z" />
        <Path d="M22 91Q25 86 40 82Q50 93 60 82Q74 85 78 91" fill="none" />
        <Path d="M32 51C21 41 21 61 32 61M68 51C79 41 79 61 68 61" />
        <Path d="M27 54L31 57M73 54L69 57" />
        <Path d="M30 44C30 17 70 17 70 44L69 55C68 82 32 82 31 55Z" />
        <Path d={fringe} fill={hair} />
        {id === 'mint-01' && (
          <>
            <Path d="M26 36Q46 26 73 36L73 44Q50 35 26 44Z" fill={hair} />
            <Path d="M36 29Q30 42 43 31Q41 39 53 28" fill={hair} />
          </>
        )}
        <G stroke="none">
          <Ellipse cx={37} cy={59} rx={3.6} ry={2.5} fill={paper} />
          <Ellipse cx={63} cy={59} rx={3.6} ry={2.5} fill={paper} />
          <Ellipse cx={41} cy={52} rx={1.8} ry={2.4} fill={ink} />
          <Ellipse cx={59} cy={52} rx={1.8} ry={2.4} fill={ink} />
        </G>
        <Path d="M38 45Q41 43 44 45M56 45Q59 43 62 45M50 55L48 58L50 59" fill="none" />
        {glasses && (
          <G fill="none">
            <Circle cx={41} cy={52} r={6.2} />
            <Circle cx={59} cy={52} r={6.2} />
            <Path d="M47 52Q50 50 53 52M30 49L35 51M65 51L70 49" />
          </G>
        )}
        <Path d={laugh ? 'M44 63H56C55 70 45 70 44 63Z' : 'M45 64Q50 68 55 64'} />
        {id === 'sun-07' && <Path d="M43 61Q41 62 41 65M57 61Q59 62 59 65" strokeWidth={1.2} />}
      </G>
      <Circle cx={50} cy={50} r={49.5} fill="none" stroke={ink} strokeOpacity={0.09} />
    </Svg>
  );
});
