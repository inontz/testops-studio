"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

/**
 * คู่มือการใช้งาน (ภาษาไทย) — drawer ที่เลื่อนออกจากขอบขวาของจอ
 */
export function HelpDrawer({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-label="คู่มือการใช้งาน">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <aside className="animate-in slide-in-from-right duration-300 absolute inset-y-0 right-0 flex w-[min(460px,100vw)] flex-col border-l bg-background shadow-2xl">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">คู่มือการใช้งาน</h2>
            <p className="text-[11px] text-muted-foreground">TestOps Studio (เวอร์ชันสาธิต)</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="ปิดคู่มือ">
            <X className="size-4" />
          </Button>
        </div>

        <ScrollArea className="flex-1">
          <div className="space-y-5 px-4 py-4 text-sm">
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                เริ่มต้น
              </h3>
              <p className="text-muted-foreground">
                TestOps Studio ช่วยจัดการการทดสอบเป็น <b>Workflow</b> — ผูกเครื่องมือทดสอบหลายตัว
                เข้าเป็น pipeline แล้วรันตามเวลา หรือกดรันเองได้ทันที
                (เวอร์ชันนี้เป็น <b>เดโม่จำลอง</b> ข้อมูลเก็บใน localStorage ของเบราว์เซอร์)
              </p>
            </section>

            <Separator />

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                1 · สร้าง Workflow
              </h3>
              <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                <li>ไปที่เมนู <b>Workflows</b> ด้านบน</li>
                <li>กดปุ่ม <b>New workflow</b> มุมขวาของหน้า</li>
                <li>ตั้ง <b>ชื่อ workflow</b> และ <b>Target</b> (URL ที่จะทดสอบ)</li>
                <li>เลือก <b>Schedule</b> และใส่ <b>Tags</b> (ถ้าต้องการ)</li>
                <li>กด <b>Add a step</b> เลือกเครื่องมือ แล้วกรอกค่า argument ของแต่ละ step — จะรันตามลำดับจากบนลงล่าง (เรียงใหม่ได้ด้วยลูกศร)</li>
                <li>กด <b>Create workflow</b> เสร็จ — การ์ดจะโผล่มาในหน้า Workflows</li>
              </ol>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                2 · ตั้งเวลา (Schedule)
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li><b>Manual</b> — รันเฉพาะเมื่อกด Run now เอง</li>
                <li><b>Hourly</b> — รันอัตโนมัติทุกชั่วโมงตรง (นาทีที่ 0)</li>
                <li><b>Daily 03:00</b> — รันอัตโนมัติวันละครั้งตอนตีสาม</li>
                <li>สวิตช์ที่มุมการ์ดคือ <b>Enable/Disable</b> — ปิดไว้ schedule จะไม่รัน</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                3 · รันและติดตามผล
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li>กด <b>Run now</b> บนการ์ด workflow (หรือ Run ใน Dashboard)</li>
                <li>ไปที่เมนู <b>Job runs</b> เพื่อดูประวัติและสถานะสด ๆ</li>
                <li>กดที่แถว run เพื่อเปิดรายละเอียด: ความคืบหน้า pipeline, <b>Console</b> (log รวมทุก step แสดงสดและเลื่อนอัตโนมัติ) และ log แยกของแต่ละ step</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                4 · หยุด (Stop) / พัก (Pause)
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li>ขณะ run กำลังทำงาน จะมีปุ่ม <b>⏸ Pause</b> / <b>▶ Resume</b> และ <b>■ Stop</b> — ปุ่มอยู่ที่หน้า Job runs, ในหน้าต่างรายละเอียด run และบนการ์ด workflow (ปุ่ม Run now จะกลายเป็น Stop run)</li>
                <li><b>Pause</b> = หยุดนาฬิกาของ run ไว้ชั่วคราว กด Resume แล้วไปต่อจากเดิม</li>
                <li><b>Stop</b> = ยกเลิก run ทันที — run จะถูกบันทึกเป็น Failed พร้อมหมายเหตุ &quot;cancelled by user&quot;</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                5 · Logs และ Live view
              </h3>
              <p className="text-muted-foreground">
                Step ที่เป็นสาย UI (<b>Playwright, Appium, Maestro</b>) จะมีภาพจำลอง browser
                แสดงในหน้ารายละเอียด run — ในเดโม่นี้เป็น <b>preview จำลอง</b> เพราะไม่มีการรัน browser จริง
              </p>
              <p className="text-muted-foreground">
                ถ้าจะให้เห็น browser แบบ <b>headed (ไม่ headless) จริง</b> ต้องรัน runner จริงบนเครื่อง/คอนเทนเนอร์
                แล้วส่งภาพหน้าจอมาแสดงในเว็บ เช่น
              </p>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li>รัน Playwright แบบ <code className="rounded bg-muted px-1">headless: false</code> บน runner พร้อม X server แล้ว stream ผ่าน <b>VNC / noVNC</b></li>
                <li>ใช้ <b>Playwright Trace Viewer</b> หรือบันทึก video แล้วเปิดดูย้อนหลัง (ง่ายกว่า และ debug ได้เต็มรูปแบบ)</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                6 · เครื่องมือในระบบ
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li><b>Playwright</b> — E2E เว็บข้าม browser</li>
                <li><b>k6 / Locust</b> — โหลดเทสต์และวัด performance</li>
                <li><b>Schemathesis / Bruno</b> — ทดสอบ API จาก OpenAPI spec / collection</li>
                <li><b>OWASP ZAP / nuclei</b> — สแกนช่องโหว่ความปลอดภัย</li>
                <li><b>Appium / Maestro</b> — ทดสอบแอปมือถือ</li>
                <li>เปิด/ปิดแต่ละตัวได้ที่เมนู <b>Tool catalog</b></li>
              </ul>
            </section>

            <Separator />

            <p className="pb-2 text-[11px] text-muted-foreground">
              หมายเหตุ: ทุกอย่างในเดโม่นี้ (workflows, runs, logs, ภาพ live view) เป็นการจำลอง
              เก็บใน localStorage ของเบราว์เซอร์ — ล้างข้อมูลเบราว์เซอร์จะ reset กลับค่าเริ่มต้น
            </p>
          </div>
        </ScrollArea>
      </aside>
    </div>
  );
}
