window.dvPapers = [
  {
    "name": "Cross-Benchmark Evaluation",
    "year": "2026 · EMNLP",
    "id": "2026.emnlp-main.1915",
    "title": "How Robust Are Automated Fact-Checking Systems? A Cross-Benchmark Evaluation",
    "zh": [
      "比较不同领域与评测指标下的核验表现，分析检索证据的质量如何影响结论。",
      ""
    ],
    "en": [
      "Compares verification across domains and metrics, including the effect of evidence quality.",
      ""
    ]
  },
  {
    "name": "ClaimCheck",
    "year": "2025 · KnowledgeNLP",
    "id": "2025.knowledgenlp-1.26",
    "title": "ClaimCheck: Automatic Fact-Checking of Textual Claims using Web Evidence",
    "zh": [
      "研究如何利用网页证据自动核验文本声明。",
      ""
    ],
    "en": [
      "Examines automated verification of textual claims using web evidence.",
      ""
    ]
  },
  {
    "name": "AVeriTeC",
    "year": "2024 · FEVER",
    "id": "2024.fever-1.1",
    "title": "The Automated Verification of Textual Claims (AVeriTeC) Shared Task",
    "zh": [
      "用最优匹配评价问答证据，同时考察结论。",
      "2024 任务命中 = 标签正确 且 问答证据分 ≥ 0.25"
    ],
    "en": [
      "Match question–answer pairs and assess evidence alongside the verdict.",
      "2024 credit = correct verdict AND evidence score ≥ 0.25"
    ]
  },
  {
    "name": "FActScore",
    "year": "2023 · EMNLP",
    "id": "2023.emnlp-main.741",
    "title": "FActScore: Fine-grained Atomic Evaluation of Factual Precision in Long Form Text Generation",
    "zh": [
      "按原子事实统计可靠材料支持的比例。",
      "支持占比 = 支持的子声明数 / 全部子声明数"
    ],
    "en": [
      "Measure how many atomic claims a reliable source supports.",
      "Supported fraction = supported claims / all claims"
    ]
  },
  {
    "name": "SummaC-ZS",
    "year": "2022 · TACL",
    "id": "2022.tacl-1.10",
    "title": "SummaC: Re-Visiting NLI-based Models for Inconsistency Detection in Summarization",
    "zh": [
      "为每句摘要选最强支持句，再对各句得分取平均。",
      "S = meanⱼ maxᵢ Xᵢⱼ"
    ],
    "en": [
      "Find the strongest supporting sentence for each summary sentence and average the scores.",
      "S = meanⱼ maxᵢ Xᵢⱼ"
    ]
  },
  {
    "name": "CHEF",
    "year": "2022 · NAACL",
    "id": "2022.naacl-main.246",
    "title": "CHEF: A Pilot Chinese Dataset for Evidence-Based Fact-Checking",
    "zh": [
      "提供中文声明与相关证据，用于评测检索及事实核查。",
      "建议分别报告证据召回率与分类 Macro-F1"
    ],
    "en": [
      "Evaluate retrieval and verification using Chinese claims and evidence.",
      "Proposed metrics: evidence recall and macro-F1"
    ]
  },
  {
    "name": "FinQA",
    "year": "2021 · EMNLP",
    "id": "2021.emnlp-main.300",
    "title": "FinQA: A Dataset of Numerical Reasoning over Financial Data",
    "zh": [
      "将金融问题转为可执行的计算程序，分别评价结果与程序。",
      "执行准确率 = 正确执行结果数 / 问题数"
    ],
    "en": [
      "Generate executable financial calculations and assess both the program and its output.",
      "Execution accuracy = correct outputs / questions"
    ]
  },
  {
    "name": "DPR",
    "year": "2020 · EMNLP",
    "id": "2020.emnlp-main.550",
    "title": "Dense Passage Retrieval for Open-Domain Question Answering",
    "zh": [
      "双编码器用于找出与声明相关的段落。",
      "sim(q,p) = E_Q(q)ᵀ E_P(p)"
    ],
    "en": [
      "Use separate encoders to retrieve passages relevant to a claim.",
      "sim(q,p) = E_Q(q)ᵀ E_P(p)"
    ]
  },
  {
    "name": "GEAR",
    "year": "2019 · ACL",
    "id": "P19-1085",
    "title": "GEAR: Graph-based Evidence Aggregating and Reasoning for Fact Verification",
    "zh": [
      "通过图注意力聚合多条证据的上下文。",
      "hᵢ′ = Σⱼ softmaxⱼ(pᵢⱼ) hⱼ"
    ],
    "en": [
      "Combine evidence through graph attention.",
      "hᵢ′ = Σⱼ softmaxⱼ(pᵢⱼ) hⱼ"
    ]
  },
  {
    "name": "FEVER",
    "year": "2018 · NAACL",
    "id": "N18-1074",
    "title": "FEVER: a Large-scale Dataset for Fact Extraction and VERification",
    "zh": [
      "把结论与完整证据集一起评价。",
      "命中 = 标签正确 且（证据不足类 或 命中完整标准证据集）"
    ],
    "en": [
      "Evaluate the verdict together with a complete set of evidence.",
      "Credit = correct label AND (insufficient information OR complete evidence set found)"
    ]
  }
];
