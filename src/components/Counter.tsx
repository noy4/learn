import { useSignal } from '@preact/signals-react';

export default function Counter() {
  const count = useSignal(0);
  return (
    <button onClick={() => count.value++}>count: {count}</button>
  );
}
