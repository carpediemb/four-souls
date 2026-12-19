import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({ value, size = 180 }) => {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 2,
      width: size,
      color: {
        dark: '#140c0a',
        light: '#f4ead5',
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div
      data-testid="room-qr"
      aria-label={`QR code to join room ${value}`}
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        overflow: 'hidden',
        border: '3px solid #140c0a',
        background: '#f4ead5',
        boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};
