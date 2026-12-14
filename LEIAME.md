# Gastos da Família — guia de instalação

App web instalável no iPhone, com sincronização em tempo real entre o casal, conciliação automática, contas a pagar, fluxo de caixa, obras (centros de custo) e alertas de pico de gastos.

## Estrutura

| Arquivo | O que é |
|---|---|
| `index.html`, `css/`, `js/`, `icons/` | O app |
| `js/config.js` | Onde entram os dados do Supabase. Vazio = modo demonstração |
| `supabase/schema.sql` | Banco de dados, segurança e a entrada do Atalho do iPhone |
| `tests/logic.test.mjs` | Testes das regras (rodar: `node --test tests/`) |

## 1. Banco de dados (Supabase, gratuito)

1. Crie uma conta em supabase.com e um projeto novo (região: São Paulo).
2. Menu **SQL Editor** → cole todo o conteúdo de `supabase/schema.sql` → **Run**.
3. Menu **Project Settings → API**: copie a **Project URL** e a chave **anon / publishable**.
4. Cole as duas em `js/config.js`.
5. (Opcional) **Authentication → Sign In / Providers → Email**: desligue "Confirm email" para não precisar confirmar por e-mail.

## 2. Colocar no ar

Qualquer hospedagem de site estático serve. Envie a pasta inteira (sem `tests/` e `supabase/`).

- **GitHub Pages**: no plano gratuito o repositório precisa ser **público**, ou seja, o código e a foto do ícone ficam visíveis para qualquer pessoa. Os dados financeiros não, eles ficam no Supabase.
- **Netlify ou Cloudflare Pages**: aceitam repositório privado, ou é só arrastar a pasta no site.

## 3. Instalar nos iPhones

Abra o endereço no **Safari** → Compartilhar → **Adicionar à Tela de Início**.
Você cria a conta e "Cria a casa". O app mostra um **código de convite** em Mais → Casa. Sua esposa cria a conta dela e entra com esse código.
Depois cadastrem as contas e cartões Nubank de cada um (Mais → Contas e cartões), com o **saldo atual**, os dias de **fechamento e vencimento** e o nome do cartão **como aparece na Carteira**.

## 4. Atalho: compras com Apple Pay entram sozinhas

Cada um faz no próprio iPhone (os dados estão em Mais → Atalho do iPhone):

1. App **Atalhos** → **Automação** → **+** → **Transação**.
2. Escolha o cartão Nubank → marque **Executar Imediatamente** → Avançar → **Nova Ação em Branco**.
3. Adicione **Obter Conteúdo de URL**:
   - URL: o endereço mostrado no app
   - Método: **POST**
   - Cabeçalhos: `apikey` = a chave mostrada no app
   - Corpo da Solicitação: **JSON**, com os campos (todos do tipo Texto):
     - `p_token` = seu código
     - `p_amount` = variável **Entrada do Atalho → Valor**
     - `p_merchant` = **Entrada do Atalho → Comerciante**
     - `p_card` = **Entrada do Atalho → Nome** (do cartão)
4. Adicione **Obter Valor do Dicionário**, com a chave `mensagem`, a partir do Conteúdo da URL.
5. Adicione **Mostrar Notificação** com esse valor. Você vê na hora "Lançado: R$ 45,90…" ou o **alerta de pico**.

### Atalho manual para Pix, débito e outros gastos

Crie um atalho comum, "Lançar gasto", com:

1. **Pedir Entrada** (número): valor.
2. **Pedir Entrada** (texto): descrição.
3. A mesma ação **Obter Conteúdo de URL**, com `p_card` = nome da conta no app (ex.: `Nubank conta`).

Se for uma entrada de dinheiro, acrescente o campo `p_kind` = `entrada`.
Para lançar com 2 toques, coloque o atalho como widget ou em Ajustes → Acessibilidade → Toque → **Toque Traseiro**.

### Alerta diário de vencimento (todo dia às 8h)

1. Atalhos → **Automação** → **+** → **Hora do Dia** → 08:00, Diariamente → **Executar Imediatamente** → Nova Ação em Branco.
2. **Obter Conteúdo de URL**: URL = endereço do alerta (Mais → Atalho do iPhone), Método **POST**, Cabeçalho `apikey`, Corpo JSON com `p_token` = seu código.
3. **Obter Valor do Dicionário**: chave `tem_alerta`.
4. **Se** o valor for verdadeiro → **Obter Valor do Dicionário** `mensagem` do Conteúdo da URL → **Mostrar Notificação**.

Sem nada vencendo, não aparece aviso. Entram: contas vencidas, de hoje e de amanhã (suas e das obras) e as faturas dos seus cartões.

## Open Finance (Meu Pluggy): lançamentos automáticos

Cada pessoa faz uma vez, com as próprias contas:

1. **meu.pluggy.ai**: crie a conta → **Conectar Minha Conta** → Nubank → autorize no app do Nubank → volte e conclua.
2. **dashboard.pluggy.ai** (mesmo e-mail): crie uma **aplicação**. Ignore o aviso de "teste de 15 dias", que não vale para uso pessoal. Em **Conectar conta**, escolha **MeuPluggy**.
3. Copie da aplicação o **Client ID** e o **Client Secret** (aba Aplicação) e o **ID da conexão** (Demo → Itens conectados).
4. No app: **Mais → Open Finance → Conectar meu Open Finance**, cole os três dados e salve.
5. Confira o vínculo "conta do banco → conta do app" e toque em **Sincronizar agora**.

Como funciona:
- O Client Secret fica criptografado no Supabase Vault. Ele não volta para o app e não vai para o GitHub.
- O servidor busca as transações a cada 6 horas. O Meu Pluggy atualiza o banco 1 vez por dia.
- Cada transação é conciliada com o que já existe (Apple Pay, contas agendadas, parcelas de orçamento) sem duplicar. O que não for reconhecido vai para **Conciliar**.
- O saldo das contas é ajustado para o saldo real do banco.
- A autorização vale 1 ano. Quando vencer, o app avisa, e basta repetir o passo 2 em "Conectar conta → MeuPluggy".

## 5. Conciliação com o extrato do Nubank

No app do Nubank, exporte o **extrato da conta** ou a **fatura do cartão** em CSV. No app, vá em Mais → Importar.
O que já estava lançado (Apple Pay, manual, contas agendadas) é **confirmado**. O que é novo entra classificado pelas regras aprendidas ou vai para **Conciliar**. Arquivos repetidos são ignorados.

## Como os números são calculados

- **Saldo da conta** = saldo informado no cadastro + todos os lançamentos realizados. Para corrigir, edite a conta e informe o saldo do banco.
- **Fatura**: compras no dia do fechamento ou depois vão para a fatura seguinte (regra do Nubank). Faturas que venceram antes do cadastro do cartão contam como pagas.
- **Fluxo de caixa**: saldo das contas + fixos + contas agendadas + faturas a vencer (com parcelas futuras). Itens vencidos e não pagos entram na data de hoje. No mesmo dia, as saídas vêm antes das entradas.
- **Alertas de pico**:
  - categoria acima de 130% da média dos 3 meses anteriores **até o mesmo dia do mês**, com diferença de pelo menos R$ 100;
  - compra maior que 3 vezes a média da categoria;
  - dia com gasto maior que 2,5 vezes a média diária.
  - Parcelas a partir da 2ª não contam.
