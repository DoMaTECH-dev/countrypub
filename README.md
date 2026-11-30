# Country Pub

Site estático em [domatech-dev.github.io/countrypub](https://domatech-dev.github.io/countrypub/) e integrado ao projeto Firebase `countrypub-5599e`.

## Persistência Firebase

- Firebase Authentication com e-mail e senha para clientes e gestão.
- Cloud Firestore:
  - `store/catalog`: catálogo público de produtos.
  - `store/inventory`: estoque compartilhado com o painel.
  - `orders/{id}`: pedidos feitos por clientes autenticados.
- Os pedidos aceitam Pix, dinheiro, cartão de crédito na entrega/retirada e cartão de débito na entrega/retirada. O método escolhido fica salvo no pedido; o site não processa cobranças Pix automaticamente.
- O acesso à gestão exige o e-mail administrativo verificado e o UID autorizado no módulo Firebase. As regras do Firestore também restringem as operações administrativas.
- A foto do produto é informada por URL; a URL é salva no catálogo do Firestore junto com as demais alterações do produto. O projeto ainda não tem um bucket do Firebase Storage para upload de arquivos.
- Vendas internas, inadimplentes e lançamentos financeiros continuam locais neste navegador.

O Firebase Web SDK e sua configuração de cliente são públicos por natureza. A segurança dos dados depende das regras do Firestore, nunca de esconder a configuração.

## Desenvolvimento

Abra o site por HTTPS ou em `localhost` para usar Authentication e Firestore. Os domínios de produção também precisam estar autorizados em Firebase Authentication > Configurações > Domínios autorizados.

Ao entrar no painel, catálogo, estoque e pedidos são carregados do Firestore. Alterações nesses dados só são confirmadas na interface depois que a gravação remota é concluída; pedidos não são apagados do Firestore pelo painel.

As regras implantadas estão versionadas em `firestore.rules` e podem ser publicadas com `firebase deploy --only firestore:rules`.
