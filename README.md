# Country Pub

Site estático em [domatech-dev.github.io/countrypub](https://domatech-dev.github.io/countrypub/) e integrado ao projeto Firebase `countrypub-5599e`.

## Persistência Firebase

- Firebase Authentication com e-mail e senha para clientes e gestão.
- Cloud Firestore:
  - `store/catalog`: catálogo público de produtos.
  - `store/inventory`: estoque compartilhado com o painel.
  - `store/admin`: vendas internas, inadimplentes, lançamentos financeiros e contas a pagar.
  - `orders/{id}`: pedidos feitos por clientes autenticados.
- O acesso à gestão é autorizado pelo UID administrativo (`mEGLRyqOsOYeIkfLtcLrz4qGseF2`). O e-mail administrativo não precisa estar verificado.
- As regras do Firestore restringem todas as operações administrativas a esse UID.
- Ao entrar no painel, catálogo, estoque, financeiro e pedidos são carregados do Firestore. As alterações são gravadas na nuvem e o painel avisa se a gravação falhar.
- Pedidos antigos salvos no navegador são importados para o Firestore na primeira entrada do admin.
- A foto do produto é informada por URL; o projeto ainda não tem um bucket do Firebase Storage para upload de arquivos.
- O carrinho continua local no navegador e não sincroniza entre dispositivos.

O Firebase Web SDK e sua configuração de cliente são públicos por natureza. A segurança dos dados depende das regras do Firestore, nunca de esconder a configuração.

## Desenvolvimento

Abra o site por HTTPS ou em `localhost` para usar Authentication e Firestore. Os domínios de produção também precisam estar autorizados em Firebase Authentication > Configurações > Domínios autorizados.

As regras implantadas estão versionadas em `firestore.rules` e podem ser publicadas com `firebase deploy --only firestore:rules`.
