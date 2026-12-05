# Plano de produção de resumos e flashcards do Banco Residência

**Proposta para implementação · 5 de dezembro de 2026.** A página de estudo continua sendo o foco. A unidade de autoria, revisão e atualização passa a ser o subfoco. A unidade de rastreabilidade é o conceito clínico vinculado a uma passagem da diretriz. Este plano abrange o modo Resumo e seu baralho oficial. A produção de livros fica para outra etapa.

## 1. O que o leitor atual já resolve e o que precisa mudar

Inspeção do [resumo de Infecção Puerperal](https://hippocampusresidencia.com.br/materiais/obstetricia--puerperio-e-lactacao--infeccao-puerperal), confrontada com o manual técnico do motor e com o código local. Os números abaixo descrevem a tela observada, sem constituir uma nova auditoria do censo.

| Observação | Decisão para o novo leitor |
|---|---|
| O sumário tem nove entradas. A primeira, numerada como 1, contém o mapa. O texto segue títulos editoriais que atravessam os quatro subfocos. | Introduzir um único capítulo 0. O restante do sumário nasce dos subfocos ativos com âncoras para os subsubfocos. Referências ficam disponíveis no capítulo e consolidadas ao final. |
| O mapa exibe 242 questões. Endometrite reúne 142 (58,68%), seguida de conceitos e fatores predisponentes com 76. | Preservar o ranking no mapa. Abrir a leitura pelos conceitos. O estudante pode saltar diretamente ao capítulo pelo mapa. |
| A explicação exibida para o primeiro subfoco repete o percentual e o campo de cobrança informa que o padrão geral está em homologação. | Fornecer uma síntese clínica localizada na diretriz e, separadamente, a descrição da cobrança com evidência do recorte selecionado. Tornar lacunas visíveis. |
| A seleção USP-SP mostra cinco questões e informa o mínimo de seis para o gráfico. Nessa tela desaparece o seletor de instituições. | Manter o seletor acessível nos estados de amostra pequena e vazia. Distinguir o exemplo de uma prova de um padrão sustentado. |
| Há questões após seções, tabelas, esquemas, oito flashcards no bloco do foco e sete pontos-chave. Em uma seção, a chamada Markdown da imagem de mastite aparece como texto. | Reaproveitar resolução, revisão FSRS e navegação. Vincular os exercícios ao objetivo da seção, verificar figuras no leitor real e eliminar repetições entre prosa, tabela, esquema e carrossel. |

O manual descreve cinco níveis, 786 focos, 2.471 subfocos e 5.116 subsubfocos. As quatro views canônicas de aluno alimentam o censo. Cada execução editorial deve registrar a versão efetivamente consumida. O plano anterior de resumos separava a criação de flashcards. A proposta mantém etapas de geração distintas e passa a compartilhar referências, conceitos e revisão entre os dois produtos. [Plano anterior](PLANO_MESTRE_RESUMOS_CLINICOS_CANONICOS.md) · [Taxonomia](../src/data/hierarquiaCompletaFiltros.json)

## 2. Contrato do material que o aluno recebe

| Unidade | Conteúdo e comportamento |
|---|---|
| Foco (L3) | Uma página em `/materiais/[slug]`, um sumário, uma edição clínica e um baralho do foco. O aluno pode abrir um capítulo isoladamente e retomar pelo mesmo endereço. |
| **0. O que mais cai na residência médica?** | Mapa do foco com visão geral e por instituição. Subfocos em ordem de recorrência, expansíveis até o subsubfoco. Número de questões, denominador explícito e período conhecido. Percentual do subfoco dentro do foco e do subsubfoco dentro do subfoco, conforme definição do snapshot e cobertura da classificação. |
| Detalhe de L4 e L5 | Ao passar o mouse, focar com teclado ou tocar em um nó, exibir um parágrafo curto com o que o estudante precisa saber. Logo abaixo, **Como a banca geralmente cobra este tópico:** seguido da operação exigida na prova e, quando sustentado, da distinção explorada nos distratores. Identificar a banca no painel. Em “Todas”, descrever o conjunto. |
| Capítulo (L4) | Um submaterial com ID estável, objetivo explícito, introdução breve, seções L5 e questões ao final dos tópicos. Pode ser produzido e revisado isoladamente usando a mesma edição das diretrizes do foco. |
| Tópico (L5) | Uma pergunta de aprendizagem orienta a escrita. Explicar a regra, o raciocínio necessário para aplicá-la e a exceção que muda a resposta. Inserir o recurso visual ou o destaque junto ao ponto que ele esclarece. Encerrar com questões verificadas daquele tópico quando disponíveis. |
| Revisão | Acesso aos cards do capítulo ou do foco, com filtro de essenciais e retorno à passagem explicativa. Manter separados os cards oficiais e os pessoais criados pelo aluno. |

**Ordem pedagógica.** O editor identifica quais conceitos o aluno precisa dominar antes de estudar o próximo subfoco. Para focos clínicos, a sequência de referência é definição, epidemiologia e fatores predisponentes, apresentação e investigação, diagnóstico, tratamento, complicações e seguimento. Prevenção entra onde faz sentido para a decisão discutida. Em outros tipos de foco, como bioestatística, a sequência pode ser definição, pressupostos, interpretação e aplicação. Registrar a ordem e sua justificativa no plano do foco. Nenhum capítulo artificial precisa ser criado para cumprir essa sequência.

**Extensão.** Cada capítulo precisa permitir resolver seus objetivos e reconhecer exceções relevantes. Conceitos simples cabem em um parágrafo. Uma decisão com vários caminhos pode ocupar uma tabela ou um algoritmo e uma explicação curta. Manter uma passagem principal por conceito e remeter a ela nos demais capítulos. A revisão corta a repetição e amplia trechos em que um residente ainda precisaria adivinhar o próximo passo. Usar português médico direto, explicar siglas na primeira ocorrência e preservar as condições das recomendações.

## 3. Como o motor transforma evidência em conteúdo

| Etapa | Trabalho | Saída que permite avançar |
|---|---|---|
| 1. Fixar o recorte | Resolver o slug pela chave canônica L3. Carregar L4 e L5 ativos, versão taxonômica, snapshot certificado, modalidade, período e instituições. | Manifesto versionado do foco com os identificadores das entradas. |
| 2. Inventariar as questões | Percorrer integralmente, com paginação, as views de acesso direto, R+, Revalida e título. Aplicar a elegibilidade, normalização institucional e caminho taxonômico do censo. Para cada ocorrência, ler ID, ano, modalidade, banca e instituição, enunciado integral, alternativas, gabarito oficial, comentário e justificativas por alternativa quando existentes. | Inventário por questão com seu caminho, versão e disponibilidade de cada campo. Comparar totais com o snapshot por nó e recorte. Explicitar duplicatas, reclassificações e questões atribuídas somente ao pai. |
| 3. Identificar a cobrança | Para cada questão, registrar qual decisão foi exigida, qual informação mudou a resposta, o papel de cada alternativa e o trecho que sustenta a interpretação. Marcar a falta de justificativa ou ambiguidade. Agrupar por conceito, L4/L5, instituição, modalidade e ano. | Evidência de prova por conceito, com IDs consultáveis internamente. Menções incidentais e distratores podem gerar vínculos secundários sem aumentar o censo. |
| 4. Ler as diretrizes na íntegra | Localizar a edição oficial vigente mais específica para a população e o contexto brasileiro do foco. Verificar no emissor revisões, erratas, complementos e substituições. Inventariar sumário, texto, quadros, recomendações, figuras e anexos. Conferir extração de tabelas, unidades, símbolos e notas contra o original. | Dossiê clínico compartilhado por todos os capítulos. Cada fonte tem título, emissor, versão/data, URL, data de consulta, identificador da cópia e localização interna. |
| 5. Cruzar diretriz e provas | Mapear cada seção e recomendação a conceitos, L4/L5 e perguntas reais. Registrar aplicabilidade, exceções e força da recomendação quando informada. Associar a métrica certificada do nó e a evidência específica de cobrança daquele conceito. | Matriz editorial com cobertura nos dois sentidos. O preceptor consegue sair de um tópico quente até a página da diretriz ou identificar uma recomendação relevante sem questão correspondente. |
| 6. Planejar e redigir | Aprovar ordem, objetivos, capítulo responsável por cada conceito, extensão necessária, recursos e exercícios candidatos. Gerar cada submaterial com as passagens locais e o contexto do foco. Produzir os textos curtos do mapa a partir das mesmas evidências. | Rascunhos por capítulo, com referências por afirmação clínica e por observação de prova. Para o estudante, agrupar citações contíguas quando a fonte for a mesma. |
| 7. Derivar os flashcards | Converter os objetivos e conceitos conferidos em perguntas de recuperação. Comparar frente e verso com a passagem original e com os demais cards. | Baralho por foco, subconjuntos por capítulo e relatório dos objetivos cobertos. |
| 8. Revisar e publicar | Executar validações estruturais, revisão clínica por preceptor e inspeção do leitor. Promover uma edição coerente do mapa editorial, capítulos e baralho. | Edição aprovada com histórico, fontes, data da revisão, diferenças em relação à edição anterior e possibilidade de retorno à última edição aprovada. |

**Regras para evidência incompleta.** O inventário cobre inclusive questões cujo comentário está ausente ou cujo gabarito diverge da diretriz vigente. Registrar o ano e a divergência para revisão. Uma alternativa errada pode documentar uma armadilha, e a diretriz sustenta sua correção. Se a fonte integral estiver indisponível, a edição estiver revogada ou uma divergência entre diretrizes afetar a decisão, registrar a pendência no conceito. Resolver com uma fonte oficial aplicável e decisão documentada do preceptor antes da publicação do trecho.

**Cobertura integral e foco clínico.** Todo item da diretriz recebe destino verificável: seção, tabela, figura, referência a outro capítulo ou justificativa de inaplicabilidade ao foco. Incluir recomendações aplicáveis com recorrência zero. Conteúdos puramente administrativos e populações fora do escopo podem receber justificativa. Quando a taxonomia carecer de um conceito aplicável, alocá-lo ao capítulo clinicamente adequado, registrar a lacuna para curadoria e conservar os totais certificados.

## 4. Como representar o calor dentro da diretriz

A ferramenta editorial apresenta a diretriz por seção e página. Ao lado de cada recomendação aparecem o nó associado, a contagem, o denominador, o período, o recorte e as questões que realmente testaram aquele conceito. O preceptor pode filtrar por banca e abrir o original. Duas recomendações da mesma página podem ter evidências diferentes. O mesmo conceito pode remeter a várias páginas e receber crédito uma única vez por questão.

| Situação | Regra de decisão |
|---|---|
| Métrica do nó disponível | Consumir `question_count`, `pct_within_parent`, `heat_score`, `priority_tier` e `is_reliable_sample` do snapshot. Preservar baixa, média, alta e crítica. Identificar quando o percentual se refere aos filhos classificados e registrar a parcela sem L5. |
| Várias recomendações sob o mesmo nó | Mostrar o calor do nó como contexto e a quantidade distinta de questões vinculadas diretamente a cada conceito como evidência editorial. Calcular essa quantidade em código, declarando o universo. A cor do pai sozinha não autoriza destacar todos os parágrafos. |
| Amostra pequena ou incerta | Respeitar o mínimo censitário de seis para a distribuição prevista no manual. Zero é distinto de dado ausente. Se houver apenas ocorrência isolada, usar “Nesta prova, a banca perguntou…” ou informar evidência insuficiente. O mínimo para exibir o gráfico, por si só, não demonstra um hábito da banca. |
| Fonte clínica nova ou essencial com baixa frequência | Incluir a recomendação e indicar sua importância clínica quando pertinente. A data e a versão explicam a atualização. O histórico de questões continua refletindo o que foi efetivamente cobrado. |

**Destaques editoriais.** A classe do destaque acompanha a evidência que motivou a escolha. O motor propõe e o preceptor confirma. Não há cota por capítulo.

| Destaque | Quando usar | Evidência necessária |
|---|---|---|
| **Isso vai cair!** | Conceito fundamental para resolver o tópico e reiteradamente exigido em provas independentes. Examinar o calor, a repetição e sua dispersão por edições no recorte declarado. | Passagem da diretriz, IDs das questões e edições que repetem a operação. Tratar o rótulo como prioridade de estudo, sem promessa de previsão. |
| **Decore isso** | Dado exato cuja lembrança altera a resposta, como um limite, intervalo, classificação ou critério já cobrado. | Questão identificável e passagem com valor, unidade, população e exceções. |
| **Armadilha na prova** | Um distrator documentado explora confusão identificável, como trocar a indicação, o momento ou a população. Explicar o que o torna plausível e qual detalhe resolve a dúvida. | ID, alternativa e justificativa disponível, mais fonte da distinção correta. Identificar a banca e o ano quando o achado for pontual. |

## 5. Questões, figuras e baralho

**Questões ao fim do tópico.** Usar o inventário completo para análise e uma seleção curta para o aluno. Selecionar por vínculo L5 e pelo objetivo de aprendizagem, variar a operação cobrada e evitar duplicar a mesma questão em vários blocos. Um tópico sem bons itens recebe registro de lacuna. Se existir apenas prática pertinente ao L4, oferecê-la no fechamento do capítulo e rotulá-la como tal. Exibir a quantidade real dos IDs disponíveis. Abrir a resolução no fluxo existente e respeitar o acesso ao gabarito e ao comentário. O tópico 0 serve à navegação e pode oferecer prática filtrada por banca.

**Imagens e esquemas.** Escolher o formato pela tarefa do aluno. Comparações lado a lado pedem tabela. Uma sequência de decisões pede fluxograma com condições nas setas. Relações entre conceitos podem pedir mapa mental. Uma pergunta de reconhecimento visual pede imagem clínica real com o achado identificado. Figuras de diretrizes só entram após verificação da licença individual compatível com as regras do projeto. Para bancos, usar o coletor do repositório, confirmar domínio público, CC0 ou CC BY no registro original e documentar fonte, autor, licença e link. Sem figura reutilizável, criar um diagrama editorial original a partir das recomendações citadas, com validação de cada ramo. Entregar WebP legível em celular, legenda, texto alternativo e equivalente textual para o percurso do algoritmo. [Coletor de imagens](../scripts/fetch_medical_image.py)

**Flashcards frente e verso.** A frente apresenta contexto suficiente para uma única pergunta. O verso dá a resposta e a condição ou exceção indispensável. Referência e retorno ao tópico ficam em campos próprios. Uma decisão que depende de população ou momento precisa desses dados na frente. Atribuir uma chave estável por conceito e objetivo para detectar paráfrases e preservar o histórico de revisão.

| Categoria do aluno | Critério editorial | Representação atual |
|---|---|---|
| Essencial | Conceito indispensável para compreender o capítulo, tomar uma decisão crítica ou resolver uma cobrança central repetida. Registrar o motivo, inclusive quando houver pouca incidência e alta importância clínica. | `essential` |
| Não essencial | Detalhe aplicável, exceção ou distinção complementar que amplia a cobertura do tema. Exigir a mesma precisão clínica. | `standard` |

A matriz deve responder, para cada objetivo aplicável, quais cards o exercitam ou onde o mesmo conceito já é testado. Conferir cobertura de tópicos frios e de exceções importantes. Evitar quotas de cards, conversão automática de cada frase, perguntas com múltiplas respostas independentes e repetição do mesmo fato em formatos distintos. [Tipos de flashcards](../src/types/flashcards.ts)

## 6. Skill editorial e implementação do motor

**Skill proposta:** `clinical-summary-production`, no diretório de skills do projeto. Seu contrato é receber um foco e o modo de trabalho (planejamento, rascunho ou revisão), interpretar o manifesto, produzir o roteiro e aplicar as regras editoriais. Entrega objetos com IDs e evidências verificáveis. Reutiliza o preceptor da especialidade e as competências existentes de esquemas visuais, fórmulas, widgets e revisão estudantil quando pertinentes. A autoria dos cards oficiais usa frente e verso. O formato cloze disponível em outros fluxos continua opcional.

**Motor proposto.** Um job editorial interno executa as etapas por foco, com lotes retomáveis por subfoco. Código determinístico resolve identidades, censos, filtros, referências, contagens e publicação. A IA interpreta questões e redige com as passagens autorizadas. O preceptor valida se cada fonte sustenta de fato a afirmação e se as ressalvas chegaram ao leitor.

| Ponto existente | Mudança planejada |
|---|---|
| [Censo](../scripts/run_recurrence_census_engine.ts) e [adaptador de materiais](../src/services/materialRecurrenceAdapter.ts) | Consumir o snapshot certificado e as chaves do censo. Ampliar a entrega editorial até L5. Corrigir as conversões que hoje exibem prioridade baixa como média e tendência insuficiente como estável. Na leitura de aluno, usar sessão e RLS conforme as regras do projeto. |
| [Gerador de insights](../scripts/generate_focus_recurrence_insights.ts) | O fluxo atual envia até oito enunciados e comentários truncados por L4, usa o recorte geral e grava como certificado. Substituir a amostragem como base de autoria por análise paginada de todas as questões e alternativas. Vincular cada observação à instituição, modalidade, edição dos dados e L4/L5. Saída inicial em rascunho. |
| [Busca de diretrizes](../src/services/guidelinesKnowledgeService.ts) e [gerador atual](../src/app/api/ai/study-generator/route.ts) | A busca de excertos ajuda a localizar passagens. Acrescentar inventário integral da edição, leitura das seções e matriz de cobertura. O gerador atual admite persistência publicada após verificações automáticas. Fazer o novo fluxo depender da revisão clínica explícita. |
| [Curadoria de questões](../src/utils/materialQuestionCurator.ts), [contrato do material](../src/types/materials.ts) e [leitor](../src/components/materials/MaterialReaderShell.tsx) | Reutilizar blocos inline, resolução, sumário, caneta e progresso. Acrescentar IDs canônicos de capítulo/tópico, vínculos de fonte e integração com os cards do capítulo. Admitir materiais legados e preservar âncoras de anotações em uma transição versionada. |

**Contratos mínimos para o protótipo.** Começar com artefatos versionados por execução. Definir persistência permanente após validar o piloto. Se houver mudança de schema, usar nova migração com RLS. Os nomes abaixo descrevem registros lógicos.

| Registro | Identidade e conteúdo mínimo |
|---|---|
| Execução | Foco, snapshot, versão taxonômica, edição das fontes, versão da skill, estado e histórico das etapas. |
| Evidência de prova | ID da questão e origem, nó canônico, banca, modalidade, ano, alternativa ou passagem, conceito e operação cobrada. |
| Evidência clínica | Documento e versão, página/seção/tabela, conceito, afirmação, população, exceções e destino editorial. |
| Capítulo e tópico | IDs estáveis L4/L5, ordem pedagógica, objetivos, conteúdo, referências, questões, recursos e estado de revisão. |
| Insight e card | Conceito, vínculos clínicos, evidência de prova quando houver, recorte do insight ou prioridade do card, versão e parecer. |

Usar chave de execução derivada do foco e das versões de entrada, checkpoints e publicação atômica. Falha parcial deixa a última edição aprovada disponível. Limitar concorrência e tentativas, guardar o motivo de rejeição e retomar apenas o trabalho afetado. Uma nova prova pode mudar calor, exercícios e texto da banca. Uma nova diretriz dispara revisão de capítulos, cards, imagens e correções de distratores ligados às passagens alteradas. Uma correção de redação preserva o ID do card e seu FSRS. Uma mudança no objetivo de recuperação exige nova identidade e tratamento explícito do card anterior.

## 7. Piloto e critérios de aceite

O piloto proposto é **Infecção Puerperal**, pois permite comparar diretamente o novo desenho com o leitor observado. A tabela usa os nomes taxonômicos como referência editorial. As contagens são as exibidas pela página na inspeção. Rótulos taxonômicos com nomes de tratamentos precisam da mesma conferência clínica que o texto.

| Ordem de leitura | Submaterial | Subsubfocos da taxonomia, em forma abreviada | Questões exibidas no L4 |
|---|---|---|---:|
| 0 | O que mais cai na residência médica? | Mapa, instituições e navegação | 242 no foco |
| 1 | Conceito, epidemiologia e fatores predisponentes | Definição de morbidade febril puerperal · fatores obstétricos predisponentes | 76 |
| 2 | Endometrite puerperal, diagnóstico e tratamento | Tríade de Bumm e microbiologia · terapia parenteral | 142 |
| 3 | Infecção de ferida obstétrica | Abscesso incisional e deiscência perineal · reconhecimento precoce da fasciíte necrosante | 10 |
| 4 | Abscesso pélvico e sepse puerperal | Investigação da falha terapêutica · abscesso pélvico, parametrite e sepse materna | 14 |

| Marco futuro | Entrega | Critério de aceite |
|---|---|---|
| A. Skill e inventário em simulação | Skill, contratos validados e relatório de entrada de um foco. | Cada questão tem destino ou pendência explícita. Totais reconciliados por escopo com o snapshot fixado. Execução repetida produz o mesmo inventário. |
| B. Dossiê e mapa de calor | Fontes vigentes na íntegra, inventário de seções e matriz conceito–diretriz–prova. | Todas as seções têm destino. Cada recomendação aplicável está alocada. O revisor distingue ausência de cobrança, falta de classificação e falta de dados. |
| C. Um capítulo em prévia | Um L4 completo, seus L5, exercício por tópico disponível, cartões essenciais e não essenciais. | Preceptor consegue confirmar cada afirmação no original e cada observação de cobrança nas questões. Condições, exceções e unidades conferidas. |
| D. Foco completo em homologação | Quatro capítulos, mapa L4/L5 e baralho revisado. | Mapa aparece uma vez como tópico 0. Leitura começa pelos conceitos. Troca de banca atualiza números e texto, e permite voltar de uma amostra pequena. Mouse, teclado e toque funcionam. Imagens, links, tabelas e fórmulas renderizam em celular e desktop. |
| E. Publicação controlada e escala | Promoção da edição revisada, teste de atualização e aplicação a focos de perfis diferentes. | Retomada após falha sem duplicação, integridade das notas e do FSRS, reversão de edição verificada. Repetir o método em foco de baixa amostra e em foco com diretrizes divergentes antes de ampliar os lotes. |

A etapa entregue agora é o planejamento. A primeira execução futura é o **inventário do piloto e seu relatório de cobertura**. Ele permite decidir se há material documental e evidência de banca suficientes antes de redigir o primeiro submaterial.
