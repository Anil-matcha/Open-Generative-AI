import { forwardRef } from 'react';

const Image = forwardRef(function Image({ src, alt = '', fill, priority, quality, loader, unoptimized, placeholder, blurDataURL, style, ...props }, ref) {
    const resolved = typeof src === 'string' ? src : src?.src;
    const fillStyle = fill ? { position: 'absolute', inset: 0, width: '100%', height: '100%', ...style } : style;
    return <img {...props} ref={ref} src={resolved} alt={alt} style={fillStyle} loading={priority ? 'eager' : 'lazy'} />;
});

export default Image;
