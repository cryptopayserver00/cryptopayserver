import Document, {
  Html,
  Head,
  Main,
  NextScript,
  type DocumentContext,
  type DocumentInitialProps,
} from 'next/document'
import { APP_NAME } from '@/packages/constants'
import { THEME_BOOT_SCRIPT } from '@/lib/theme'

type Props = DocumentInitialProps & { nonce?: string }

export default class MyDocument extends Document<Props> {
  static async getInitialProps(ctx: DocumentContext): Promise<Props> {
    const initialProps = await Document.getInitialProps(ctx)
    const headerNonce = ctx.req?.headers['x-nonce']
    const nonce = Array.isArray(headerNonce) ? headerNonce[0] : headerNonce
    return {
      ...initialProps,
      nonce: typeof nonce === 'string' && nonce ? nonce : undefined,
    }
  }

  render() {
    const { nonce } = this.props
    return (
      <Html lang="en" suppressHydrationWarning>
        <Head nonce={nonce}>
          <meta charSet="utf-8" />
          <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
          <link rel="icon" href="/logo.svg?v=2" type="image/svg+xml" />
          <link rel="icon" href="/favicon-32x32.png?v=2" type="image/png" sizes="32x32" />
          <link rel="icon" href="/favicon-16x16.png?v=2" type="image/png" sizes="16x16" />
          <link rel="shortcut icon" href="/favicon.ico?v=2" />
          <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" sizes="180x180" />
          <meta name="theme-color" content="#0F766E" />
          <link rel="manifest" href="/manifest.json" />
          <meta name="apple-mobile-web-app-capable" content="yes" />
          <meta name="mobile-web-app-capable" content="yes" />
          <meta name="apple-mobile-web-app-status-bar-style" content="default" />
          <meta name="apple-mobile-web-app-title" content={APP_NAME} />
          <script
            nonce={nonce}
            dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }}
          />
        </Head>
        <body className="bg-background text-foreground">
          <Main />
          <NextScript nonce={nonce} />
        </body>
      </Html>
    )
  }
}
