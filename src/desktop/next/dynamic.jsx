import { Suspense, lazy } from 'react';

export default function dynamic(load, { loading: Loading } = {}) {
    const Lazy = lazy(async () => {
        const mod = await load();
        return { default: mod.default || mod };
    });
    return function Dynamic(props) {
        return (
            <Suspense fallback={Loading ? <Loading /> : null}>
                <Lazy {...props} />
            </Suspense>
        );
    };
}
