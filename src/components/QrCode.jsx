import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function QrCode({ value, size = 160, alt = 'Member QR Code' }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(String(value || 'IRONPULSE'), {
      width: size,
      margin: 1,
      color: { dark: '#14161a', light: '#ffffff' }
    })
      .then((url) => {
        if (alive) setDataUrl(url);
      })
      .catch(() => {
        if (alive) setDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div style={{ inlineSize: size, blockSize: size, display: 'grid', placeItems: 'center', color: '#555', fontSize: '0.8rem' }}>
        QR loading...
      </div>
    );
  }

  return <img src={dataUrl} width={size} height={size} alt={alt} style={{ borderRadius: 6 }} />;
}
