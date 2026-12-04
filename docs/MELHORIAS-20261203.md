# Atualização da base — 03/12/2026

Ordem solicitada: **1 → 4 → 5 → 6 → 7 → 8**. Os pontos 2 e 3 do relatório (fila e confiabilidade do WhatsApp) não são declarados resolvidos por esta atualização.

## O que esta etapa entrega

1. **Vínculo da cobrança da oficina:** a cobrança não escolhe a última locação ativa por nome/cliente. A tela consulta os contratos do cliente na empresa responsável, destaca os que correspondem ao carro e período e pede confirmação. É possível selecionar explicitamente um contrato original após substituição, ou cobrar sem contrato no cadastro do locatário. O banco valida empresa e cliente, exige analista, aprovação e orçamento inalterado, grava o vínculo na manutenção e no pedido do débito e impede cobrança duplicada. Chamadas antigas passam pela regra nova e recusam ambiguidade. Cobranças anteriores não são reescritas.

   **Valor da parcela (03/12):** na cobrança, pode-se informar o valor de cada parcela. Vazio divide o valor da manutenção; um valor maior faz a diferença entrar como **juros** (ex.: R$ 355 em 10 × R$ 36 = R$ 360, R$ 5 de juros). Menor que o necessário é recusado; juros acima do valor da manutenção também. O débito guarda valor da manutenção, juros e valor da parcela.

4. **Primeira otimização do carregamento:** categorias e painel são solicitados em paralelo. A aba Veículos de clientes passa a ter consulta enxuta, sem baixar o estoque e todas as manutenções; dados completos são solicitados quando necessário ao abrir o orçamento. As demais seções mantêm a consulta compatível atual. Isso é uma melhoria inicial, não uma paginação completa nem uma alegação de ganho de tempo medido em produção. Sem a nova função de leitura, a interface mantém a consulta antiga; erro de acesso não é tratado como função ausente.

5. **Controle das migrações:** manifesto com ordem e SHA-256 dos dois SQLs desta atualização; comando `npm run check:migracoes`; registro `public.sistema_migracoes` após aplicação. Esse controle não atesta os 95 SQLs históricos: a conferência da produção continua necessária. Documentação antiga recebe aviso e link para este documento. Não apagar nem reaplicar indiscriminadamente migrações históricas.

6. **Primeira divisão dos módulos:** confirmação da cobrança em `oficina-cobranca.mjs`; carregamento em `oficina-carregamento.mjs`; estilos em `oficina.css`; autorização de recursos em `api-modulos.cjs`. A oficina ainda tem partes grandes: a separação de estoque, notas, orçamento e OS deve continuar em mudanças menores com testes. Não houve reconstrução geral.

7. **Permissões por recurso:** RECRUTA e as rotas de WhatsApp compartilhadas aceitam módulo Locação ou Oficina na empresa selecionada. Rotas contratuais e financeiras existentes continuam exigindo Locação. O desenvolvedor continua sendo exigido para configurar IA. A autorização de cada RPC e arquivo permanece no banco; esse ajuste não concede acesso a todas as empresas atendidas nem permite contornar RLS.

8. **Verificação de publicação:** `npm run verificar` reúne manifesto, TypeScript, novos testes, oficina, locação, financeiro, HTTP e WhatsApp. Workflow GitHub Actions em Windows, com Node 24, para PR, push em main e branches codex/** e execução manual. Os testes não usam o Supabase de produção. O workflow informa falhas, mas a exigência de aprovação desse check e o bloqueio da publicação na Vercel dependem das configurações do repositório; não foram presumidos nem alterados automaticamente. O primeiro resultado real do Actions deve ser conferido após o push.

## Ativar no Supabase

Executar `sql/aplicar_melhorias_20261203.sql`, inteiro, no SQL Editor como **postgres**, depois das migrações atuais da oficina. O arquivo aplica, nesta ordem:

1. `sql/20261203_01_oficina_vinculo.sql`.
2. `sql/20261203_04_oficina_painel.sql`.

Cada etapa tem sua própria transação. Caso a segunda falhe, a primeira pode já estar aplicada: guardar a mensagem, corrigir a dependência e reaplicar o conjunto, que admite repetição. A nova cobrança pede a migração quando ela não existe; não recorre ao vínculo antigo inseguro. A leitura do painel tem alternativa compatível. Não reaplicar SQLs históricos da oficina depois destes, pois eles podem restaurar definições antigas.

Conferência como postgres:

```sql
select codigo, aplicada_em from public.sistema_migracoes order by aplicada_em;
```

Revisão de cobranças antigas deve ser feita separadamente, com lista de registros e aprovação; a instalação não move débitos ou recebimentos.

## Próxima fase: Strategia, KM e manutenção preventiva

Documentação fornecida pelo usuário: https://app.strategiarastreamento.com.br/api/doc . O esquema público em https://app.strategiarastreamento.com.br/apidoc/api.json declara consultas de dispositivos, atualizações, histórico e eventos e autenticação `user_api_hash`. O `host=127.0.0.1` do exemplo não é configuração de produção. Faltam credenciais no servidor e amostra real de um dispositivo autorizado para validar odômetro, unidade e contadores diários. Não foi ativada sincronização nesta etapa.

Dados e regras propostos:

- Vínculo explícito empresa + ID do carro + ID do dispositivo; placa usada para conferência, sem depender do nome do locatário.
- Leituras com instante original, instante de coleta, origem, unidade e qualidade. Guardar leitura manual separadamente da telemetria. Não transformar ausência de comunicação em zero KM rodado.
- Resumo diário no fuso de Manaus. Confirmar se a API entrega distância do dia ou odômetro acumulado. Contador diário não pode ser somado como se fosse odômetro nem importado repetidamente.
- Idempotência por dispositivo, instante/origem e registro externo; tratamento de eventos atrasados, páginas, relógio do rastreador e reinício do contador.
- Troca de óleo em 10.000 km e intervalo definido de 10.000 km: próximo vencimento em 20.000 km. Aviso antecipado configurável; aviso ao atingir ou ultrapassar o limite, não apenas se uma leitura for exatamente 20.000. Registrar nova execução para iniciar o próximo ciclo.
- Alerta único por manutenção/ciclo/faixa, com responsável, ciência e conclusão. Repetir sincronização não cria várias notificações iguais.
- Carro parado no GPS e carro indisponível na operação são medidas distintas. GPS usa sequência de pontos válidos, velocidade/ignição e lacunas de sinal; oficina usa entrada e conclusão da manutenção. Mostrar intervalo e qualidade da medição.
- Comparar KM rodado por ocupação no período e levar o custo/manutenção ao locatário efetivamente responsável, considerando substituições e contratos encerrados.

Primeira integração deve ser somente de consulta. Não enviar comandos de bloqueio, apagar trajetos ou alterar configuração do rastreador. A chave fica no servidor e deve ser removida de logs/URLs de diagnóstico.

## Próxima fase: análise documental pelo WhatsApp + n8n

Confirmado: investigador humano; n8n ainda não instalado. Não há automação ativa nem documentos enviados por esta etapa.

Fluxo acordado como proposta:

1. Locatário abre o link de cadastro existente e anexa CNH; o sistema registra uma análise pendente, com ID único, nome e contato. Falta/ilegibilidade de documento gera pendência, não reprovação automática.
2. A fila mostra análises pendentes, enviadas ao investigador, aguardando resposta, aprovadas e reprovadas. Todos os estados guardam autor e data. Anexo e cadastro não são tratados como aprovação.
3. n8n recebe um evento autenticado do sistema. Busca o documento no servidor, envia CNH + nome + contato ao investigador cadastrado e registra o ID da mensagem. Não criar links públicos permanentes para CNH e não colocar o conteúdo dos documentos em logs.
4. A resposta do investigador é associada à análise pelo ID e ao remetente configurado; respostas sem vínculo ficam para conferência. Mensagens repetidas não criam decisões duplicadas. IA pode resumir, mas não deve inventar conclusão nem interpretar resposta ambígua como aprovação.
5. Operador seleciona **Aprovado** ou **Reprovado**, com motivo interno e registro de quem decidiu. Não reprovar automaticamente pelo nome, documento ilegível ou ausência de resposta. Motivo interno e mensagem enviada ao cliente são campos distintos.
6. O sistema cria uma tarefa única de mensagem final. n8n envia o modelo apropriado e devolve os estados enviado/entregue/falhou. Se passou a janela de atendimento do WhatsApp, usar modelo aprovado pelo provedor. Retentar gravação não pode reenviar mensagem já confirmada.
7. Falhas aparecem numa fila de recuperação, com reprocessamento e alerta de prazo. Decisão, envio e entrega são estados diferentes.

Antes da instalação: escolher onde hospedar o n8n, confirmar o número WhatsApp Business, número autorizado do investigador e modelos das mensagens. A API oficial e os webhooks já existentes devem ser aproveitados. O n8n orquestra; as permissões, decisões e trilha oficial ficam no sistema. A fila confiável e a idempotência do WhatsApp (pontos 2/3 do relatório) são dependências para automatizar envio em produção sem duplicidade.

## Limite atual da verificação no GitHub

O teste SQL completo de Contas a receber usa sql/app_locatario.sql, que está local e ainda não versionado nesta base. Para não publicar esse trabalho pendente sem revisão, verificar:ci executa os testes unitários e de navegador de Contas a receber e as suítes SQL de pagamentos, locação e oficina. verificar continua executando também o SQL completo localmente. Revisar e versionar a funcionalidade do app permitirá incluir essa suíte adicional no GitHub.
