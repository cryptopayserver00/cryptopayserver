import Link from 'next/link'
import { HelpCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Separator } from '@/components/ui/separator'
import { CPS_DISCORD_URL, CPS_DOCS_URL, CPS_TELEGRAM_URL } from '@/packages/constants/pricing'

interface DrawerType {
  openDrawer: boolean
  setOpenDrawer: (value: boolean) => void
}

type FaqItem = { q: string; a: string }

export default function HelpDrawer(props: DrawerType) {
  const { t } = useTranslation()
  const pricingFaqs = t('pricing.faqs', { returnObjects: true })
  const faqList: FaqItem[] = Array.isArray(pricingFaqs) ? (pricingFaqs as FaqItem[]) : []

  const items: { question: string; answer: React.ReactNode }[] = [
    {
      question: t('help.whatIsCps'),
      answer: t('help.whatIsCpsAnswer'),
    },
    {
      question: t('help.howToPay'),
      answer: (
        <div className="space-y-1.5">
          <p>{t('help.howToPayIntro')}</p>
          <p className="pt-1 font-medium">{t('help.howToPayQr')}</p>
          <ol className="list-inside list-decimal space-y-1 text-muted-foreground">
            <li>{t('help.howToPayStep1')}</li>
            <li>{t('help.howToPayStep2')}</li>
            <li>{t('help.howToPayStep3')}</li>
          </ol>
        </div>
      ),
    },
    ...faqList.map((item) => ({
      question: item.q,
      answer: item.a,
    })),
  ]

  return (
    <Dialog open={props.openDrawer} onOpenChange={props.setOpenDrawer}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5" />
            {t('help.title')}
          </DialogTitle>
        </DialogHeader>

        <Separator className="my-2" />

        <div className="space-y-6">
          <Accordion type="single" collapsible className="w-full">
            {items.map((item, index) => (
              <AccordionItem key={index} value={`item-${index}`}>
                <AccordionTrigger className="text-left text-sm">{item.question}</AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>

          <div className="space-y-1.5 rounded-lg border p-4">
            <p className="text-sm font-medium">{t('help.moreQuestions')}</p>
            <p className="text-sm text-muted-foreground">
              <Link
                href={CPS_DOCS_URL}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline-offset-4 hover:underline"
              >
                {t('common.docs')}
              </Link>
              {' · '}
              <Link
                href={CPS_TELEGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline-offset-4 hover:underline"
              >
                {t('common.telegram')}
              </Link>
              {' · '}
              <Link
                href={CPS_DISCORD_URL}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline-offset-4 hover:underline"
              >
                {t('common.discord')}
              </Link>
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
