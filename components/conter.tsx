"use client";

import { useState } from "react"

export function Counter() {
    const [count, setCount] = useState(0);
    return (
        <button onClick={() => setCount(count + 1)} className="mt-6 rounded-lg border px-4 py-2">点击次数{count}</button>
    )
}
