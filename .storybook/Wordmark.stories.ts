import Wordmark from '../src/components/Wordmark.astro';

export default {
  title: 'コンポーネント/Wordmark',
  component: Wordmark,
  tags: ['autodocs'],
  args: { href: '/', label: 'nemumi トップページへ' },
  parameters: {
    docs: {
      story: { height: '3rem' },
      description: {
        component:
          '三日月とサイト名を組み合わせたロゴです。提供するラベルで、リンク先を伝えます。',
      },
    },
  },
};

export const Default = {};
