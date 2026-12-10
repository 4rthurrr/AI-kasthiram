"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

interface KitQrCodeProps {
  value: string;
  size?: number;
  label?: string;
}

export function KitQrCode({ value, size = 112, label }: KitQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0B192C",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg border border-slate-200 bg-slate-100 animate-pulse shrink-0"
        aria-label={label ?? "Generating QR code"}
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt={label ?? `QR code for ${value}`}
      width={size}
      height={size}
      className="rounded-lg border border-slate-200 bg-white shrink-0"
    />
  );
}
