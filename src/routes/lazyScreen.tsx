import { Suspense, lazy, type ComponentProps, type ComponentType } from 'react';
import { Center, Loader } from '@mantine/core';

/**
 * Load a screen on first visit instead of in the main bundle.
 * Each screen gets its own Suspense boundary so only the page area
 * shows a loader while its chunk downloads.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyScreen<M extends Record<K, ComponentType<any>>, K extends keyof M & string>(
  loader: () => Promise<M>,
  name: K,
) {
  const Screen = lazy(() => loader().then((m) => ({ default: m[name] })));
  return function LazyScreen(props: ComponentProps<M[K]>) {
    return (
      <Suspense fallback={<Center h={300}><Loader color="pink" /></Center>}>
        <Screen {...props} />
      </Suspense>
    );
  };
}
