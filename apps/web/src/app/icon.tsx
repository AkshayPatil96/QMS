import { ImageResponse } from 'next/og';

export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 8,
        background: '#4f46e5',
        color: 'white',
        fontWeight: 700,
        fontSize: 17,
      }}
    >
      Q
    </div>,
    size,
  );
}
