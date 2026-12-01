import { useId, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import glass from '../assets/design/jar-glass.json';

const liquid = {
  sage: [glass.fillTopColor, glass.fillBottomColor],
  amber: ['#F3DDA3', '#E2C99F'],
  terra: ['#F4D6C2', '#DFAF91'],
};

export default function JarGauge({ fill, width = 32, height = 46, tone = 'sage', lidColor = glass.lidColor, children }: { fill: number; width?: number; height?: number; tone?: keyof typeof liquid; lidColor?: string; children?: ReactNode }) {
  const clipId = `jar${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const amount = Number.isFinite(fill) ? Math.max(0, Math.min(1, fill)) : 0;
  const totalHeight = height * glass.height / glass.bodyHeight;
  const fillTop = glass.bodyTop + glass.bodyHeight * (1 - amount);
  return (
    <View style={{ width, height: totalHeight }}>
      <Svg pointerEvents="none" width={width} height={totalHeight} viewBox={`0 0 ${glass.width} ${glass.height}`} preserveAspectRatio="none">
        <Defs>
          <ClipPath id={clipId}><Path d={glass.clip} /></ClipPath>
          <LinearGradient id={`${clipId}fill`} x1={0} y1={fillTop} x2={0} y2={glass.bodyTop + glass.bodyHeight} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={liquid[tone][0]} /><Stop offset={1} stopColor={liquid[tone][1]} />
          </LinearGradient>
        </Defs>
        {/* Glass lifts the surface underneath slightly; it never paints a white cutout. */}
        <Path d={glass.glass} fill={glass.glassColor} opacity={0.10} />
        <G clipPath={`url(#${clipId})`}><Rect x={0} y={fillTop} width={glass.width} height={glass.bodyHeight * amount} fill={`url(#${clipId}fill)`} opacity={0.88} /></G>
        <Path d={glass.clip} fill="none" stroke={glass.outlineColor} strokeWidth={1.3} strokeLinejoin="round" strokeLinecap="round" />
        <Path d={glass.lid} fill={lidColor} />
        <Path d={glass.lid} fill="none" stroke={glass.lidOutlineColor} strokeWidth={1} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
      {children ? <View style={{ position: 'absolute', top: totalHeight * glass.bodyTop / glass.height, bottom: 2, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View> : null}
      {/* Keep the original glass reflection above the fill and any Jar label. */}
      <Svg pointerEvents="none" width={width} height={totalHeight} viewBox={`0 0 ${glass.width} ${glass.height}`} preserveAspectRatio="none" style={{ position: 'absolute', top: 0, left: 0 }}><Path d={glass.shine} fill={glass.shineColor} opacity={glass.shineOpacity} /></Svg>
    </View>
  );
}
