---
name: pr-refactor
description: Refatora arquivos de código e testes com mais de 400 linhas no diff de um PR. Use quando o usuário pedir o fluxo de até quatro horas com votação unânime de quatro modelos.
---

# Refatorar arquivos grandes de um PR

Execute o fluxo na raiz do repositório. Com `/goal $pr-refactor`, use o PR da branch atual. Se o usuário indicar um número, como em `/goal $pr-refactor 123`, use o PR indicado.

Refatore todos os arquivos de código e testes com mais de 400 linhas no diff do PR escolhido. Execute o fluxo até obter aprovação unânime ou completar quatro horas no total, o que ocorrer primeiro.

## 1. Fixe o escopo e o relógio

Registre início e prazo absolutos em UTC. Compartilhe o prazo com os agentes e confira o tempo antes de cada lote, votação e nova tentativa. Reserve tempo para verificar os resultados. Quando o prazo chegar, interrompa o trabalho, inclusive o delegado, e entregue o estado parcial. Não reinicie o relógio ao mudar de arquivo, agente ou rodada.

Identifique o PR, sua base e seu head. Fixe os SHAs e o merge-base. Liste os caminhos presentes no head que foram adicionados, modificados, copiados ou renomeados no diff do PR. Use o arquivo inteiro, com o caminho final. Proteja mudanças locais preexistentes e isole o trabalho desta execução. Inventarie dados, lockfiles e artefatos gerados separadamente, sem editá-los.

Para cada arquivo de código ou testes de N linhas físicas na versão inicial do PR, com N > 400, fixe o mínimo de iterações em `ceil(N / 20)` e o teto final em `floor(85 * N / 100)` linhas. Conte a última linha mesmo sem quebra final. Por exemplo, 1.001 linhas exigem 51 iterações e admitem até 850 linhas. Não compense um arquivo com outro. Registre os testes e contratos da versão inicial.

## 2. Implemente em paralelo por arquivo

Atribua um responsável a cada arquivo, respeite os limites de concorrência e coordene mudanças de interfaces. Cada responsável deve ler as regras do projeto, mapear chamadores, dados, efeitos, validações, erros, permissões e custos de leitura. Compare alternativas como funções puras, closures e classes quando ajudarem. Separe leitura, decisão e gravação. Dê um nome de domínio a cada consulta em fluxos compostos. Compartilhe regras entre prévia e gravação. Preserve ordenação, campos opcionais, fuso, histórico, comportamento da interface e acessibilidade.

Uma iteração testa uma mudança ou alternativa concreta, compara seu efeito com o estado anterior e decide mantê-la, ajustá-la ou descartá-la. Registre alvo, alternativa e evidência de cada decisão em um diário fora do diff. Não conte linhas editadas, releituras passivas, execuções repetidas ou formatação automática como iterações. Valide em blocos pequenos e volte aos pontos que ainda exigem esforço para entender.

Reduza duplicação, estados intermediários e abstrações dispensáveis. Preserve nomes claros, guard clauses e uma decisão por etapa. Não encurte nomes nem use abreviações para bater a meta. Separe condições compostas em etapas com nomes claros. Não empilhe decisões na mesma linha, misture cenários independentes, apague documentação útil, burle o formatador ou transfira linhas para outro arquivo. Preserve cenários, asserções e entradas determinantes de cada teste. Conte qualquer código auxiliar novo no custo da solução.

## 3. Verifique antes de votar

Use o formatador e a configuração do projeto. Refaça a contagem e audite o diff, os registros, a densidade do código e as interfaces. Rode testes focados, a suíte completa e as verificações exigidas pelo repositório. Confira se os testes antigos passam na proposta e se os testes de caracterização passam na versão original. Faça a revisão final de nomes e textos prevista pelo projeto e repita as verificações se ela modificar o código. Nunca inicie builds ou servidores sem autorização.

## 4. Faça a votação independente

Congele um diff unificado entre a versão inicial e a candidata verificada. Convide Fable 5.2, Astra 6.3, Neon e Opus 5.5 para avaliações novas e independentes. Entregue a cada um apenas o diff e a mesma cédula. Use lotes idênticos por arquivo se o diff não couber. Não compartilhe histórico, metas, avaliações anteriores ou resultados dos testes. Não substitua modelos indisponíveis. Use esta cédula em todas as rodadas.

> A é a versão anterior e B é a proposta. Leia apenas o diff fornecido. Para cada arquivo, vote A ou B em legibilidade, consistência, facilidade de manutenção e corretude. Dê também um voto geral. Cite evidências concretas, o principal contra-argumento e qualquer incerteza. Distinga regressões observáveis de riscos hipotéticos. Em empate aparente, explique o desempate. Não edite arquivos nem execute testes.

Exija B dos quatro modelos em todos os critérios e no voto geral de cada arquivo. Voto ausente não é aprovação. Se houver dissenso, investigue a objeção, melhore a solução, verifique as metas e repita a votação com quatro avaliadores independentes sobre o diff atualizado dos arquivos afetados. Invalide votos de arquivos alterados ou afetados por dependências. Não repita a votação de uma proposta inalterada só para mudar o placar.

## 5. Entregue o resultado

Informe duração, escopo, arquivos excluídos, linhas antes e depois, redução percentual e iterações por arquivo. Mostre os votos por critério, divergências, verificações, limitações e qualquer pendência. Só declare sucesso se todos os requisitos tiverem sido atendidos. Não faça commit nem push sem solicitação explícita.
