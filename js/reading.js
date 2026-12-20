const reading=[
 [
  "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods",
  2009,
  "https://cormack.uwaterloo.ca/cormacksigir09-rrf",
  "多搜索渠道排名融合",
  "只表达检索优先级，不增加独立证据数量"
 ],
 [
  "The Probabilistic Relevance Framework: BM25 and Beyond",
  2009,
  "https://dl.acm.org/doi/10.1561/1500000019",
  "目标声明或问题到正文片段的词面检索",
  "未阅读全文；不同BM25实现的IDF处理不同，不输出事实关系"
 ],
 [
  "The Use of MMR, Diversity-Based Reranking for Reordering Documents and Producing Summaries",
  1998,
  "https://www.cs.cmu.edu/afs/.cs.cmu.edu/Web/People/jgc/publication/MMR_DiversityBased_Reranking_SIGIR_1998.pdf",
  "选择相关且较少冗余的候选证据",
  "多样性不是出版机构独立性；不能过滤掉必要反证"
 ],
 [
  "On the resemblance and containment of documents",
  1997,
  "https://www.cs.princeton.edu/courses/archive/spring13/cos598C/broder97resemblance.pdf",
  "文档shingles、相似性与包含性、MinHash基础",
  "近似转载候选不等于同一事实；LSH不是精确查询"
 ],
 [
  "Detecting Near-Duplicates for Web Crawling",
  2007,
  "https://archives.iw3c2.org/www2007/papers/paper215.pdf",
  "大规模近重复网页的SimHash指纹筛选",
  "64位和距离3是论文特定实验设置，不是本项目阈值"
 ],
 [
  "Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks",
  2019,
  "https://aclanthology.org/D19-1410/",
  "双编码语义向量召回方法基础",
  "原始英语实验不证明中文事实核查能力；模型许可另查"
 ],
 [
  "BGE M3-Embedding: Multi-Lingual, Multi-Functionality, Multi-Granularity Text Embeddings Through Self-Knowledge Distillation",
  2024,
  "https://arxiv.org/html/2402.03216v3",
  "多语言dense/sparse/multi-vector检索",
  "arXiv标题随版本有M3-Embedding等变体；bge-small-zh-v1.5不是BGE-M3 checkpoint"
 ],
 [
  "XNLI: Evaluating Cross-lingual Sentence Representations",
  2018,
  "https://aclanthology.org/D18-1269/",
  "包含中文的多语种NLI评测基础",
  "数据许可未单独核对；NLI关系分数不是世界事实真值"
 ],
 [
  "AVeriTeC: A Dataset for Real-world Claim Verification with Evidence from the Web",
  2023,
  "https://proceedings.neurips.cc/paper_files/paper/2023/file/cd86a30526cd1aff61d6f89f107634e4-Paper-Datasets_and_Benchmarks.pdf",
  "真实网页证据的问题答案分解、解释及时间泄漏控制",
  "英文任务；当前代码具体版本和再分发条款仍需在使用前确认"
 ],
 [
  "Do We Need Language-Specific Fact-Checking Models? The Case of Chinese",
  2024,
  "https://aclanthology.org/2024.emnlp-main.113/",
  "中文文档级证据选择与高词面重合反标签对抗测试",
  "已读仓库以对抗数据为主；未验证现成DLR权重或完整训练脚本"
 ],
 [
  "Trafilatura: A Web Scraping Library and Command-Line Tool for Text Discovery and Extraction",
  2021,
  "https://aclanthology.org/2021.acl-demo.15.pdf",
  "正文抽取、导航与页脚清除",
  "中文表格／动态网页需验证；日期抽取仍需溯源核对"
 ],
 [
  "HeidelTime",
  2010,
  "https://aclanthology.org/S10-1071/",
  "时间表达规范化"
 ],
 [
  "Allen · Maintaining Knowledge about Temporal Intervals",
  1983,
  "https://doi.org/10.1145/182.358434",
  "时间关系"
 ],
 [
  "TabVer",
  2024,
  "https://aclanthology.org/2024.tacl-1.89/",
  "表格事实验证"
 ],
 [
  "TSVer",
  2025,
  "https://aclanthology.org/2025.emnlp-main.1519/",
  "时间序列"
 ],
 [
  "SciFact",
  2020,
  "https://aclanthology.org/2020.emnlp-main.609/",
  "科学论断"
 ],
 [
  "On Calibration of Modern Neural Networks",
  2017,
  "https://proceedings.mlr.press/v70/guo17a.html",
  "概率校准"
 ],
 [
  "Selective Classification for Deep Neural Networks",
  2017,
  "https://arxiv.org/abs/1705.08500",
  "拒答"
 ],
 [
  "Rumors in a Network",
  2009,
  "https://arxiv.org/abs/0909.4370",
  "特定传播假设下的来源估计"
 ],
 [
  "BEIR",
  2021,
  "https://arxiv.org/abs/2104.08663",
  "检索泛化"
 ],
 [
  "Implicit Temporal Reasoning for Evidence-Based Fact-Checking",
  2023,
  "https://aclanthology.org/2023.findings-eacl.13/",
  "时间证据"
 ],
 [
  "Passage Re-ranking with BERT",
  2019,
  "https://arxiv.org/abs/1901.04085",
  "段落重排"
 ],
 [
  "Making Monolingual Sentence Embeddings Multilingual",
  2020,
  "https://aclanthology.org/2020.emnlp-main.365/",
  "跨语言检索"
 ]
]
