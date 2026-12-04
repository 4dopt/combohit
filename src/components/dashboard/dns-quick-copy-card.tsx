"use client";

import { useState } from "react";
import { Check, Copy, Globe } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface DnsRecordRow {
  type: "A" | "CNAME" | "MX" | "TXT";
  host: string;
  value: string;
  priority?: string;
}

const DEFAULT_RECORDS: DnsRecordRow[] = [
  {
    type: "CNAME",
    host: "@",
    value: BRAND.edgeHost,
  },
  {
    type: "CNAME",
    host: "www",
    value: BRAND.edgeHost,
  },
  {
    type: "MX",
    host: "@",
    value: BRAND.mailHost,
    priority: "10",
  },
  {
    type: "TXT",
    host: "@",
    value: `v=spf1 include:${BRAND.mailHost} ~all`,
  },
];

export function DnsQuickCopyCard() {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  async function handleCopy(value: string, idx: number) {
    await navigator.clipboard.writeText(value);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 1800);
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-zinc-700" />
            <CardTitle className="text-base">
              Quick-Copy White-Label DNS Setup
            </CardTitle>
          </div>
          <span className="text-xs text-zinc-500 font-mono">TTL: Auto / 3600</span>
        </div>
        <CardDescription>
          Point your domain registrar records to our managed edge and mail
          clusters for automatic TLS and email routing.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border border-zinc-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Host</th>
                <th className="px-3 py-2 font-medium">Target / Value</th>
                <th className="px-3 py-2 font-medium">Priority</th>
                <th className="px-3 py-2 text-right font-medium">Copy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 bg-white font-mono">
              {DEFAULT_RECORDS.map((rec, idx) => (
                <tr key={`${rec.type}-${rec.host}-${idx}`}>
                  <td className="px-3 py-2.5 font-semibold text-zinc-900">
                    {rec.type}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-700">{rec.host}</td>
                  <td className="px-3 py-2.5 text-zinc-800">{rec.value}</td>
                  <td className="px-3 py-2.5 text-zinc-500">
                    {rec.priority ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 font-sans"
                      onClick={() => handleCopy(rec.value, idx)}
                    >
                      {copiedIndex === idx ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
