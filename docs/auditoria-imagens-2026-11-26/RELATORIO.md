# Auditoria das imagens das questões do Banco Residência

**25–26 de novembro de 2026 · Supabase de produção e acervo local**

**Confirmei o cérebro com olhos e sinal de mais em pelo menos 49 arquivos distintos servidos pelo site. Em 27, o gorro de Natal pôde ser identificado.** A marca está presente até em gráficos, tabelas e exames aparentemente em escala de cinza. Há mais três arquivos com identificação comercial escrita, um de cada plataforma: Estratégia, MedEvo e Medway. Juntos, esses achados alcançam 50 questões, todas presentes na visão pública. Os números de marcas são mínimos visualmente confirmados.

**2.884 questões têm pelo menos uma imagem quebrada. Em 2.807, todos os vínculos cadastrados falham.** A visão pública contém 2.728 das questões com quebra. Dos 3.155 URLs que falham, todos têm homônimo no acervo local. Em 809 questões com falha, encontrei também um candidato independente na extração Sanar, com forte concordância de enunciado e alternativas e figura no mesmo campo.

[Inventário completo](inventario.zip) · [Questões com mascote e identificação do gorro](mascote-por-questao.csv) · [Demais achados e observações por posição](achados-visuais.csv) · [Evidência do mascote e do dano em ECG](evidencias.png) · [Variante com gorro, antes e depois do realce](gorro.png)

## Cobertura

| Unidade | Resultado |
|---|---:|
| Questões nas quatro tabelas canônicas / IDs na visão pública | 257.090 / 246.257 |
| Questões com pelo menos um vínculo de imagem / presentes na visão pública | 7.196 / 6.600 |
| Posições com vínculo no enunciado / em alternativas | 7.519 / 372 |
| URLs distintas testadas / com arquivo decodificável | 7.311 / 4.156 |
| Arquivos servidos distintos por SHA-256 | 4.125 |
| Posições que abriram / posições que falharam | 4.699 / 3.192 |
| Questões com falha total / parcial dos vínculos cadastrados | 2.807 / 77 |

A quebra atinge **342 das 372 posições de alternativas** e 2.850 posições de enunciado. As figuras de alternativas estão distribuídas por 91 questões. O componente atual reconhece endereços relativos sob /storage/questoes/. Os objetos ausentes falharam também em consulta direta ao bucket. [Componente de questões](../../src/components/QuestionCard.tsx)

### Anos recentes e legado

| Recorte | Questões com vínculo | Alguma quebra | Todas quebradas | Parte quebrada | Com marca de plataforma ou mascote |
|---|---:|---:|---:|---:|---:|
| 2027 | 10 | 5 | 5 | 0 | 0 |
| 2026 | 324 | 164 | 163 | 1 | 14 |
| 2025 | 476 | 127 | 119 | 8 | 1 |
| 2027 legado | 10 | 5 | 5 | 0 | 0 |
| 2026 legado | 311 | 163 | 162 | 1 | 11 |
| 2025 legado | 461 | 127 | 119 | 8 | 1 |
| Legado | 5.658 | 1.645 | 1.568 | 77 | 14 |
| Fora do legado | 1.538 | 1.239 | 1.239 | 0 | 36 |
| View | 6.600 | 2.728 | 2.656 | 72 | 50 |
| Todos | 7.196 | 2.884 | 2.807 | 77 | 50 |

Há 985 questões cadastradas como 2027, 13.657 como 2026 e 10.982 como 2025. As linhas anuais incluem os IDs legados daquele ano. Em 2027, apenas cinco das dez questões com vínculo tinham ao menos uma figura acessível. O conteúdo de um objeto ausente não pôde ser inspecionado na URL publicada.

| Tabela | Questões com vínculo | Alguma quebra | Todas quebradas | Parte quebrada | Com marca de plataforma ou mascote |
|---|---:|---:|---:|---:|---:|
| questions_direto | 6.796 | 2.761 | 2.684 | 77 | 14 |
| questions_rplus | 123 | 121 | 121 | 0 | 0 |
| questions_revalida | 277 | 2 | 2 | 0 | 36 |
| questions_titulo | 0 | 0 | 0 | 0 | 0 |

R+ concentra falhas de entrega em 121 das 123 questões com mídia. O Revalida tem outro perfil: só duas questões com quebra e marcas visíveis em dezenas de figuras. As 688 questões de título também entraram no censo.

## O cérebro, a cruz e o gorro

A busca examinou os 4.125 arquivos servidos distintos. O primeiro modelo procurou o cérebro com cruz. Para o modelo natalino, usei exemplares encontrados nos próprios arquivos, incluindo um gráfico e um ECG, e procurei a forma em várias escalas, tanto no quadro inteiro quanto na região central. Também examinei em pranchas os candidatos com base no contraste entre vermelho e azul e na luminosidade. A revisão visual diferencia uma cruz isolada, comum em figuras médicas, da composição de mascote e gorro. Os anexos preservam o hash, a região quando disponível, a questão e a posição. A leitura por contraste é uma derivação de auditoria.

Em **IDOR-2026-CIR-16107**, a figura vem de endereço do Supabase e contém o mascote. Em **INEPREVALIDA-2016-MPS-21817**, a forma do gorro aparece sobre o gráfico após realce cromático. Uma inspeção por nome do domínio, OCR puro ou cor azul saturada perderia esses casos. O inventário discrimina “gorro identificado” e “mascote confirmado, gorro indeterminado”. Não foi possível atribuir todos os símbolos a uma empresa específica pelos pixels.

**Distribuição do mascote.** Os 49 arquivos ocorrem em 47 questões. Há 14 arquivos confirmados em itens de 2026, 0 em 2025 e 0 em 2027. Entre os arquivos ligados a IDs da tabela legada, 11 exibem o mascote. No acervo local, 12 URLs quebradas têm homônimo em que a marca já foi confirmada. Há também vestígios inconclusivos em cópias locais, assinalados no anexo 06.

A auditoria histórica de 4 a 7 de novembro registrava 211 positivos em 5.363 endereços. Dos positivos anteriores, 84 URLs literais reaparecem nesta coleta. O relatório antigo não conserva hashes que permitam comprovar a continuidade dos bytes. Os alertas antigos estão no anexo 16, inclusive onde a inspeção atual ficou inconclusiva. As alegações de ausência de marca não têm precisão mensurada em amostra independente.

## Texto comercial, créditos de outras instituições e marcas de captura

| Questão | Inscrição verificada na figura | Leitura |
|---|---|---|
| HOSBOS-2025-CIR-6836 | med.estrategia.com/public | Rodapé da tomografia com referência ao Estratégia. |
| FACULDADEDEM-2024-CIR-11975 | medway.com.br | Endereço da Medway dentro da radiografia. |
| UFMSHUMAP-2018-CIR-14634 | “Adaptado por MedEvo devido à falta de imagem” | O arquivo identifica a plataforma e declara a substituição da imagem original. |
| CENTROUNIVER-2017-MPS-10614 | Fragmento “égia” ao lado da ilustração | Possível marca cortada. A identidade comercial ficou indeterminada. |
| UNIVERSIDADE-2025-CLM-9629 | Crédito a publicação da USP | A questão está cadastrada para a UNITAU. A atribuição da publicação descreve a fonte. |
| UNESPHCFMB-2024-CLM-29737 / UNIFESPEPM-2017-GIN-5720 / USPHCRP-2020-URO-967 | FMB/UNESP, acervo Nuprev UNIFESP e laboratório HC FMRP USP | Créditos compatíveis com as instituições dos itens. |

Sete arquivos trazem “Apowersoft Screen Capture Pro”. Há créditos a MedicinaNet e Pneumoimagem. Entre os endereços atuais, 100 usam o domínio api.medevo.com.br. O domínio e as inscrições nos pixels têm colunas independentes. A revisão não confirmou a inscrição Sanar nos pixels servidos. O acervo extraído dessa empresa aparece no inventário com sua procedência. Termos do texto cadastrado, como “estratégia” numa opção de conduta, estão separados das marcas nas figuras.

## Figuras incorretas, incompletas e ausentes

| Resultado principal por posição cadastrada | Posições |
|---|---:|
| exibível sem homologação documental | 4.588 |
| quebrada | 3.192 |
| marca de plataforma ou mascote confirmado | 52 |
| correta documentada | 33 |
| figura parcial, adaptada ou de outro item | 12 |
| marca de software | 7 |
| artefato visual confirmado | 6 |
| exibível com indício comercial | 1 |

Uma posição recebe um resultado principal. Observações adicionais conservam falhas simultâneas, como adaptação declarada mais marca comercial.

- **SUSSP-2020-PED-15453.** O enunciado pede um traçado de monitor. A figura 1 é um ponto de 10 × 11 pixels, a figura 2 é um símbolo de 14 × 12 e a figura 3 está quebrada. O original local da mesma questão mostra o traçado e a indicação “FC = 39”. O anexo 06 identifica os dois arquivos da extração.
- **USPHCFMUSP-2026-OBS-13763.** Há dois marcadores e um arquivo com a cardiotocografia. A imagem da extração independente traz também o Doppler colorido e o espectro, ausentes na apresentação atual.
- **HSM-2022-MPS-16783.** A primeira figura é apenas o cabeçalho “Cidade X / Cidade Y”, em 400 × 25 pixels. A segunda está indisponível. Faltam os números pedidos no comando.
- **HFASP-2018-MPS-9075.** Falha o gráfico de esperança de vida. As três figuras que abrem são símbolos isolados da legenda.
- **UFRJ 2008, IDs pdr_43107 a pdr_43111.** Os cinco itens repetem um ECG legendado como ampliação da questão 1. Os comandos tratam de testes de glicemia, prevalência, candidíase ou otite. O caso é compartilhado. A legenda comprova a referência cruzada, mas a intenção editorial depende do caderno integral. No item pdr_43101 o vínculo do ECG está quebrado.
- **Imagens que abrem com dano.** Três ECGs têm retângulo central com contraste alterado: HIAEEINSTEIN-2022-CLM-0062, UFRNHUOL-2022-CIR-15614 e ICFUCRS-2015-CLM-18878. Em AMRIGS-2019-MPS-16914, o rótulo central do ecomapa ficou borrado. Em UNIVERSIDADE-2020-CLM-1186, parte do ECG aparece coberta pela barra de um visualizador.

**Figuras sem URL.** A diferença entre a maior numeração citada e os anexos disponíveis revela 208 posições sem vínculo em 84 questões. Um arquivo composto pode reunir dois painéis. O cruzamento também encontrou 453 registros de figura na fonte independente em campo sem mídia, abrangendo 431 questões. A triagem textual encontrou 559 menções em 554 questões, além de 489 menções ambíguas a quadros em 480 questões. A busca complementar encontrou 111 menções em 88 questões. Há uma alternativa E vazia em EXP-DIR-1444, com causa indeterminada. Esses grupos se sobrepõem.

## Imagens disponíveis localmente

O inventário físico inclui **26.982 arquivos raster**, com **24.902 hashes distintos**, em data/, public/ e scripts/samples_medevo/. São 22.596 WebP, 2.475 PNG e 1.911 JPEG, incluindo cópias de trabalho e materiais auxiliares. Todas as 3.155 URLs ausentes têm homônimo local. Para cada nome pesquisado, os homônimos encontrados representam um único conteúdo por hash. Isso identifica bytes candidatos e ainda deixa em aberto a pertinência à questão. O anexo 06 assinala marcas já reconhecidas por hash.

Na base local da Sanar há **56.109 questões**, das quais 3.325 contêm mídia, com 3.466 posições e 3.399 pares únicos de arquivos. O cruzamento encontrou candidatos para **3.256 questões canônicas**. Entre os pares de itens houve 2.649 correspondências fortes, 523 prováveis e 154 com ano divergente. O critério forte combinou elevada similaridade do enunciado com concordância das alternativas. O arquivo é confrontado por campo. Quando um enunciado tem várias figuras, o pareamento textual sozinho não confirma sua ordem. Em 809 questões com quebra há candidato forte no mesmo campo.

Foram identificados 664 PDFs distintos. A busca por texto indexou 416 documentos e 6.382 páginas, localizando trechos de 696 questões. Entre 409 registros de recorte ou piloto há 394 reproduções com pixels idênticos aos extraídos do PDF e âncora de texto no bloco documentado, três sem âncora confirmada e duas com divergência de pixels apesar da âncora. Lotes podem repetir um recorte. A classificação “correta documentada”, atribuída a 33 posições de 20 questões, exigiu o mesmo ID e posição, bytes publicados iguais aos do recorte, reprodução a partir do PDF, âncora no enunciado atual e inspeção da figura.

| Candidato local | Motivo da reprovação para o item |
|---|---|
| SESPE-2025-PED-9929 e SESPE-2025-PED-6925 | A TC torácica do caso foi associada a uma ultrassonografia pélvica da questão 60. A mesma ultrassonografia corresponde à SESPE-2025-GIN-1326. |
| SUSBA-2024-GIN-3454, GIN-2837 e PED-14721 | O recorte mostra apenas o título “QUESTÃO 19”. |
| SUSBA-2024-CIR-10834, CIR-4992 e CIR-9432 | O recorte mostra apenas o título “QUESTÃO 16”. |
| UERJHUPE-2024-GIN-2427 | O cabeçalho CEPUERJ foi associado ao item que pede uma tabela POP-Q. |
| IAMSPEHSPE-2022-CIR-14786 | O candidato traz esquema de fístula anal. O comando se refere à figura abdominal. |

**Tabela legada.** Foram lidos os 130.024 IDs atuais de questions. Desses, 129.976 também existem nas tabelas canônicas. Em 5.627 registros há mídia no campo histórico de imagens. Em todos esses registros, a lista literal de endereços difere da atual. Para os 246.257 IDs da visão pública, a lista de figuras de enunciado conferiu com a canônica em todos os registros. Os 5.494 endereços históricos entregaram imagens decodificáveis. Entre elas há 3.574 conteúdos distintos sem hash igual ao de uma figura canônica servida. Em 1.535 posições de 1.532 questões, a URL da mesma posição histórica abriu embora a atual falhasse. Em 77 pares, os bytes históricos coincidem com o homônimo local. O anexo 23 inclui a busca central do mascote no acervo histórico. As cópias legadas entram como contraprova com sua proveniência e suas limitações.

## Por que há WebP quebrado ou visualmente degradado

1. **Objeto indisponível.** As 3.155 URLs quebradas também falharam no acesso direto ao objeto da rota de produção. O Storage respondeu HTTP 400, com not_found e código interno 404. A falha ocorre antes da decodificação. A consulta comprova que o arquivo está ausente naquele endereço. O histórico disponível não distingue exclusão, prefixo errado ou envio incompleto.
2. **Tipo HTTP incorreto.** Entre as 4.156 URLs que abriram, os bytes identificaram 4.138 WebP, 11 JPEG e sete PNG. Dos WebP, 3.011 vieram como text/plain e 1.127 como image/webp. O Chrome conseguiu decodificar todos os 4.156 arquivos a partir da origem de produção. A sessão sem login foi redirecionada à página inicial. O teste valida entrega e decodificação nessa origem, com a política da página pública. Não houve verificação dos 7.196 exercícios em sessão de aluno.
3. **Compressão com perdas.** Os hashes dos 3.399 originais da extração Sanar conferem com o SQLite. As versões WebP mantiveram dimensões, número de quadros e valor mínimo do alfa. Todas apresentam alteração de pixels. O PSNR ficou abaixo de 30 dB em 63 pares e abaixo de 25 dB em dois, com mínimo de 24,45 dB. O PSNR mede a diferença global. Uma linha fina ou uma legenda pode mudar mesmo quando o índice é alto. O crawler indica qualidade 95. Outro conversor prevê qualidade 88 em parte dos arquivos. [Crawler](../../scripts/sanar_mass_crawler.mjs) · [Conversor](../../scripts/gate1_convert_webp.mjs)
4. **Tratamento localizado da marca.** Em 1.599 pares de antes e depois do acervo de higienização, as dimensões coincidem e os bytes diferem. Em 300 pares, o arquivo tratado tem bytes idênticos aos servidos atualmente, correspondendo a 296 conteúdos distintos. No ECG ilustrado, a diferença média absoluta no quarto central da área é 18,05 em escala de 0 a 255, contra 0,60 na periferia. O retângulo cruza a grade do traçado. Scripts anteriores embranquecem pixels, filtram ou recompõem a região central e depois salvam em WebP. A comparação demonstra que o artefato surgiu entre as duas versões. A atribuição a uma execução específica exige histórico por arquivo. [Tratamento de pixels](../../scripts/zero_out_remaining_watermarks.mjs) · [Tratamento regional](../../scripts/inpaint_medq_watermark.py)

## O alcance da conclusão

A coleta consultou o Supabase e o Storage em modo de leitura, com paginação e conferência das contagens. Foram examinados campos de mídia, enunciado, alternativas e comentários. Um GIF de Harvard citado apenas como referência bibliográfica foi excluído da contagem. Nos comentários, os formatos pesquisados não revelaram vínculo de imagem.

A cobertura é censitária para as linhas canônicas e URLs de mídia identificadas. **“Exibível sem homologação documental” significa que o arquivo abre e que faltou prova suficiente para declarar integridade, ausência de marca e correspondência exata com a prova.** A inspeção individual em pranchas, a ampliação seletiva, o OCR e os filtros de forma podem deixar passar marcas sutis ou cortadas. Uma figura nunca cadastrada, ausente do texto e sem fonte correspondente também pode escapar. Para um arquivo indisponível, a classificação visual vale exclusivamente para a cópia efetivamente examinada.

## Índice do inventário

Os CSVs usam UTF-8 e separador ponto e vírgula. O ID identifica a questão. Posição e número identificam a ocorrência. A coluna na_view permite restringir a consulta aos itens da visão pública. Caminhos de arquivos locais partem da raiz do projeto.

| Anexos | Conteúdo |
|---|---|
| 01, 02, 03 | Censo das 257.090 questões, resumo dos itens com indício e auditoria das 7.891 posições. |
| 04, 17, 18 | Marcadores sem vínculo, menções textuais, evidência externa e alternativas vazias. |
| 05 | Achados visuais associados a questão, posição, URL e hash. |
| 06, 07 | Candidatos cruzados e inventário físico dos arquivos locais. |
| 08, 09 | Original e WebP da Sanar, comparação antes e depois da higienização. |
| 10, 11, 12 | Similaridade visual, localização por página e validação dos recortes de caderno. |
| 13 | Entrega por URL, resposta independente do Storage, dimensões, tipo HTTP e teste no Chrome. |
| 14, 15, 16 | Leituras nos pixels, termos no texto da questão e alertas históricos. |
| 19, 20, 21 | Tabela legada, entrega dos seus endereços e candidatos para posições atualmente quebradas. |
| 22, 23 | Triagem por hash, evidências do gorro e escores de busca. Escore isolado não confirma presença. |

