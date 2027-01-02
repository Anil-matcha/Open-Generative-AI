import { forwardRef } from 'react';
import { navigate } from './router.js';

const Link = forwardRef(function Link({ href, replace, scroll, prefetch, onClick, target, ...props }, ref) {
    const url = typeof href === 'string' ? href : `${href?.pathname || ''}${href?.search || ''}${href?.hash || ''}`;
    const handleClick = (event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (target === '_blank' || url.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(url)) return;
        event.preventDefault();
        navigate(url, { replace, scroll });
    };
    return <a {...props} ref={ref} href={url} target={target} onClick={handleClick} />;
});

export default Link;
