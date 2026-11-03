import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"

export function Faq({ items }: { items: Array<{ q: string; a: string }> }) {
  return (
    <Accordion multiple={false} defaultValue={["faq-0"]} className="border-t border-border">
      {items.map((it, i) => (
        <AccordionItem key={it.q} value={`faq-${i}`} className="border-border">
          <AccordionTrigger className="py-5 text-left text-[15px] font-medium text-foreground hover:no-underline [&[data-state=open]]:text-foreground [&>svg]:text-muted-foreground">
            {it.q}
          </AccordionTrigger>
          <AccordionContent className="max-w-[65ch] pb-5 text-[15px] leading-relaxed text-muted-foreground">{it.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
