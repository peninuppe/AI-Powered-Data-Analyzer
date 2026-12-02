export interface SampleBundle {
  id: string;
  name: string;
  domain: string;
  description: string;
  sourceFileName: string;
  rawFileName: string;
  cleanedFileName: string;
  sourceCode: string;
  rawCsv: string;
  cleanedCsv: string;
}

const RETAIL_SOURCE_CODE = `import pandas as pd
import numpy as np
from scipy import stats
import matplotlib.pyplot as plt
import seaborn as sns


def clean_retail_sales(raw_path: str, cleaned_path: str) -> pd.DataFrame:
    df = pd.read_csv(raw_path)

    # 1. Remove internal audit notes column not used in downstream analytics
    df = df.drop(columns=["internal_notes"])

    # 2. Standardize whitespace and category casing
    df["region"] = df["region"].str.strip().str.title()
    df["channel"] = df["channel"].str.strip().str.title()

    # 3. Strip currency symbols and convert numeric columns
    df["revenue"] = pd.to_numeric(
        df["revenue"].astype(str).str.replace(r"[$,]", "", regex=True),
        errors="coerce",
    )
    df["unit_cost"] = pd.to_numeric(
        df["unit_cost"].astype(str).str.replace(r"[$,]", "", regex=True),
        errors="coerce",
    )
    df["order_date"] = pd.to_datetime(df["order_date"]).dt.strftime("%Y-%m-%d")

    # 4. Drop exact duplicate orders
    df = df.drop_duplicates()

    # 5. Impute missing discount_pct and unit_cost using column median
    df["discount_pct"] = df["discount_pct"].fillna(df["discount_pct"].median())
    df["unit_cost"] = df["unit_cost"].fillna(df["unit_cost"].median())

    # 6. Derive net margin percentage feature
    df["net_margin_pct"] = ((df["revenue"] - df["unit_cost"]) / df["revenue"] * 100).round(2)

    df.to_csv(cleaned_path, index=False)
    return df


def run_analysis(df: pd.DataFrame) -> None:
    # Descriptive statistics & frequency counts
    summary = df.describe()
    region_counts = df["region"].value_counts()

    # Group-wise revenue performance by region and channel
    regional_perf = df.groupby("region")["revenue"].agg(["count", "mean", "median", "std"])
    channel_perf = df.groupby("channel")["revenue"].mean()

    # Correlation matrix across commercial variables
    corr_matrix = df[["revenue", "unit_cost", "units_sold", "discount_pct", "net_margin_pct"]].corr()

    # Welch's two-sample t-test: Online vs In-Store revenue
    online_rev = df[df["channel"] == "Online"]["revenue"]
    store_rev = df[df["channel"] == "In-Store"]["revenue"]
    t_stat, p_val = stats.ttest_ind(online_rev, store_rev, equal_var=False)

    # OLS linear regression: units_sold predicting revenue
    slope, intercept, r_val, reg_p, std_err = stats.linregress(df["units_sold"], df["revenue"])

    # Visualizations
    sns.barplot(data=df, x="region", y="revenue")
    sns.histplot(df["revenue"], kde=True)
    sns.heatmap(corr_matrix, annot=True)
    sns.regplot(data=df, x="units_sold", y="revenue")
    sns.lineplot(data=df, x="order_date", y="revenue")
    plt.savefig("retail_analysis_figures.png")
`;

const RETAIL_RAW_CSV = `order_id,order_date,region,channel,units_sold,revenue,unit_cost,discount_pct,internal_notes
1001,2026-01-05, north ,online,14,$1420.00,$780.00,5.0,ok
1002,2026-01-08,North,In-Store,9,$840.00,$490.00,2.5,verified
1003,2026-01-12,SOUTH,Online,18,$1910.00,$1010.00,8.0,promo
1004,2026-01-16,south,in-store,7,$640.00,$390.00,,missing_disc
1005,2026-01-20,East ,Online,22,$2380.00,$1210.00,10.0,vip
1006,2026-01-24,east,In-Store,11,$1020.00,$610.00,4.0,ok
1007,2026-02-02,West,Online,16,$1740.00,$910.00,6.5,ok
1008,2026-02-06, west ,in-store,8,$710.00,,3.0,cost_na
1009,2026-02-11,North,Online,19,$2050.00,$1060.00,7.5,ok
1009,2026-02-11,North,Online,19,$2050.00,$1060.00,7.5,ok
1010,2026-02-15,South,In-Store,10,$910.00,$540.00,3.5,ok
1011,2026-02-20,East,Online,25,$2690.00,$1380.00,11.0,bulk
1012,2026-02-25,West,In-Store,6,$550.00,$340.00,2.0,ok
1013,2026-03-03,North,Online,21,$2240.00,$1150.00,,missing_disc
1014,2026-03-07,South,Online,15,$1590.00,$850.00,6.0,ok
1015,2026-03-12,East,In-Store,12,$1130.00,$670.00,4.5,ok
1016,2026-03-18,West,Online,17,$1850.00,$950.00,7.0,ok
1017,2026-03-22,North,In-Store,8,$750.00,$450.00,2.5,ok
1018,2026-03-28,South,Online,20,$2120.00,$1100.00,8.5,promo
1018,2026-03-28,South,Online,20,$2120.00,$1100.00,8.5,promo
1019,2026-04-04,East,Online,26,$2840.00,$1440.00,12.0,vip
1020,2026-04-09,West,In-Store,9,$820.00,$495.00,3.0,ok
1021,2026-04-14,North,Online,23,$2490.00,$1270.00,9.0,ok
1022,2026-04-19,South,In-Store,11,$990.00,$590.00,4.0,ok
1023,2026-04-25,East,In-Store,13,$1240.00,$730.00,5.0,ok
1024,2026-05-02,West,Online,18,$1960.00,,7.5,cost_na
1025,2026-05-08,North,In-Store,10,$930.00,$560.00,3.5,ok
1026,2026-05-14,South,Online,22,$2360.00,$1200.00,9.5,promo
1027,2026-05-20,East,Online,28,$3050.00,$1540.00,12.5,bulk
1028,2026-05-26,West,In-Store,7,$660.00,$405.00,2.0,ok
1029,2026-06-03,North,Online,24,$2610.00,$1320.00,9.5,ok
1030,2026-06-09,South,In-Store,12,$1090.00,$645.00,4.5,ok
1031,2026-06-15,East,Online,29,$3180.00,$1600.00,13.0,vip
1032,2026-06-21,West,Online,19,$2080.00,$1070.00,8.0,ok`;

const RETAIL_CLEANED_CSV = `order_id,order_date,region,channel,units_sold,revenue,unit_cost,discount_pct,net_margin_pct
1001,2026-01-05,North,Online,14,1420,780,5,45.07
1002,2026-01-08,North,In-Store,9,840,490,2.5,41.67
1003,2026-01-12,South,Online,18,1910,1010,8,47.12
1004,2026-01-16,South,In-Store,7,640,390,6.75,39.06
1005,2026-01-20,East,Online,22,2380,1210,10,49.16
1006,2026-01-24,East,In-Store,11,1020,610,4,40.2
1007,2026-02-02,West,Online,16,1740,910,6.5,47.7
1008,2026-02-06,West,In-Store,8,710,930,3,-30.99
1009,2026-02-11,North,Online,19,2050,1060,7.5,48.29
1010,2026-02-15,South,In-Store,10,910,540,3.5,40.66
1011,2026-02-20,East,Online,25,2690,1380,11,48.7
1012,2026-02-25,West,In-Store,6,550,340,2,38.18
1013,2026-03-03,North,Online,21,2240,1150,6.75,48.66
1014,2026-03-07,South,Online,15,1590,850,6,46.54
1015,2026-03-12,East,In-Store,12,1130,670,4.5,40.71
1016,2026-03-18,West,Online,17,1850,950,7,48.65
1017,2026-03-22,North,In-Store,8,750,450,2.5,40
1018,2026-03-28,South,Online,20,2120,1100,8.5,48.11
1019,2026-04-04,East,Online,26,2840,1440,12,49.3
1020,2026-04-09,West,In-Store,9,820,495,3,39.63
1021,2026-04-14,North,Online,23,2490,1270,9,49
1022,2026-04-19,South,In-Store,11,990,590,4,40.4
1023,2026-04-25,East,In-Store,13,1240,730,5,41.13
1024,2026-05-02,West,Online,18,1960,930,7.5,52.55
1025,2026-05-08,North,In-Store,10,930,560,3.5,39.78
1026,2026-05-14,South,Online,22,2360,1200,9.5,49.15
1027,2026-05-20,East,Online,28,3050,1540,12.5,49.51
1028,2026-05-26,West,In-Store,7,660,405,2,38.64
1029,2026-06-03,North,Online,24,2610,1320,9.5,49.43
1030,2026-06-09,South,In-Store,12,1090,645,4.5,40.83
1031,2026-06-15,East,Online,29,3180,1600,13,49.69
1032,2026-06-21,West,Online,19,2080,1070,8,48.56`;

const CLINICAL_SOURCE_CODE = `import pandas as pd
import numpy as np
from scipy.stats import f_oneway, chi2_contingency, pearsonr
import matplotlib.pyplot as plt
import seaborn as sns


def preprocess_cohort(raw_csv: str, cleaned_csv: str) -> pd.DataFrame:
    df = pd.read_csv(raw_csv)

    # Drop duplicate patient entries
    df = df.drop_duplicates()

    # Trim whitespace and normalize treatment arm names
    df["treatment_arm"] = df["treatment_arm"].str.strip().str.title()
    df["response_status"] = df["response_status"].str.strip().str.title()

    # Drop rows missing critical outcome biomarker
    df = df.dropna(subset=["hba1c_pct", "response_status"])

    # Mean imputation for fasting glucose
    df["fasting_glucose"] = df["fasting_glucose"].fillna(df["fasting_glucose"].mean()).round(1)

    # Filter extreme BMI sensor errors using 1.5 * IQR rule
    q1 = df["bmi"].quantile(0.25)
    q3 = df["bmi"].quantile(0.75)
    iqr = q3 - q1
    df = df[(df["bmi"] >= q1 - 1.5 * iqr) & (df["bmi"] <= q3 + 1.5 * iqr)]

    # Feature engineering: metabolic risk index
    df["risk_score"] = (df["bmi"] * 0.4 + df["hba1c_pct"] * 3.2).round(2)

    df.to_csv(cleaned_csv, index=False)
    return df


def evaluate_biomarkers(df: pd.DataFrame) -> None:
    desc = df.describe()
    arm_counts = df["treatment_arm"].value_counts()

    # Group comparison across treatment arms
    arm_means = df.groupby("treatment_arm")[["hba1c_pct", "fasting_glucose"]].mean()

    # One-way ANOVA across 3 treatment arms for HbA1c
    groups = [g["hba1c_pct"].values for _, g in df.groupby("treatment_arm")]
    f_stat, anova_p = f_oneway(*groups)

    # Chi-Square test of independence: treatment_arm vs response_status
    contingency = pd.crosstab(df["treatment_arm"], df["response_status"])
    chi2, chi_p, dof, _ = chi2_contingency(contingency)

    # Correlation analysis: BMI vs HbA1c and glucose
    corr = df[["age", "bmi", "fasting_glucose", "hba1c_pct", "risk_score"]].corr()
    r_val, p_val = pearsonr(df["bmi"], df["hba1c_pct"])

    # Charts
    sns.barplot(data=df, x="treatment_arm", y="hba1c_pct")
    sns.histplot(df["hba1c_pct"])
    sns.heatmap(corr, annot=True)
    df["response_status"].value_counts().plot(kind="pie")
    plt.savefig("clinical_cohort_summary.png")
`;

const CLINICAL_RAW_CSV = `patient_id,treatment_arm,age,bmi,fasting_glucose,hba1c_pct,response_status
P001, standard ,54,28.4,132,7.4,Improved
P002,STANDARD,61,31.2,146,7.9,Stable
P003,Standard,49,26.8,,7.1,Improved
P004,Standard,58,29.5,138,7.6,Stable
P005,Standard,63,32.1,152,8.1,Stable
P006,Standard,52,27.9,129,7.3,Improved
P007,Standard,59,30.4,141,7.7,Stable
P008,Standard,55,28.7,135,7.5,Stable
P009, standard,60,31.0,144,7.8,Stable
P009, standard,60,31.0,144,7.8,Stable
P010,Intensive,51,26.1,108,6.2,Improved
P011, intensive ,56,27.4,114,6.4,Improved
P012,Intensive,47,25.2,102,5.9,Improved
P013,Intensive,62,28.9,,6.7,Improved
P014,Intensive,53,26.5,110,6.3,Improved
P015,Intensive,57,27.8,116,6.5,Improved
P016,Intensive,48,25.6,105,6.1,Improved
P017,Intensive,60,29.1,119,6.8,Stable
P018,Intensive,54,26.9,112,6.4,Improved
P019,Control,59,30.8,158,8.4,Stable
P020, control ,64,33.4,168,8.9,Stable
P021,Control,57,29.9,151,8.2,Stable
P022,Control,62,32.6,164,8.7,Stable
P023,Control,55,29.2,149,8.0,Improved
P024,Control,66,34.1,172,9.1,Stable
P025,Control,58,30.5,155,8.3,Stable
P026,Control,61,31.8,161,8.6,Stable
P027,Control,63,32.9,,8.8,Stable
P028,Control,56,64.5,160,8.5,Stable
P029,Standard,57,29.0,136,,Improved
P030,Intensive,50,25.8,107,6.0,`;

const CLINICAL_CLEANED_CSV = `patient_id,treatment_arm,age,bmi,fasting_glucose,hba1c_pct,response_status,risk_score
P001,Standard,54,28.4,132,7.4,Improved,35.04
P002,Standard,61,31.2,146,7.9,Stable,37.76
P003,Standard,49,26.8,136.4,7.1,Improved,33.44
P004,Standard,58,29.5,138,7.6,Stable,36.12
P005,Standard,63,32.1,152,8.1,Stable,38.76
P006,Standard,52,27.9,129,7.3,Improved,34.52
P007,Standard,59,30.4,141,7.7,Stable,36.8
P008,Standard,55,28.7,135,7.5,Stable,35.48
P009,Standard,60,31,144,7.8,Stable,37.36
P010,Intensive,51,26.1,108,6.2,Improved,30.28
P011,Intensive,56,27.4,114,6.4,Improved,31.44
P012,Intensive,47,25.2,102,5.9,Improved,28.96
P013,Intensive,62,28.9,136.4,6.7,Improved,33
P014,Intensive,53,26.5,110,6.3,Improved,30.76
P015,Intensive,57,27.8,116,6.5,Improved,31.92
P016,Intensive,48,25.6,105,6.1,Improved,29.76
P017,Intensive,60,29.1,119,6.8,Stable,33.4
P018,Intensive,54,26.9,112,6.4,Improved,31.24
P019,Control,59,30.8,158,8.4,Stable,39.2
P020,Control,64,33.4,168,8.9,Stable,41.84
P021,Control,57,29.9,151,8.2,Stable,38.2
P022,Control,62,32.6,164,8.7,Stable,40.88
P023,Control,55,29.2,149,8,Improved,37.28
P024,Control,66,34.1,172,9.1,Stable,42.76
P025,Control,58,30.5,155,8.3,Stable,38.76
P026,Control,61,31.8,161,8.6,Stable,40.24
P027,Control,63,32.9,136.4,8.8,Stable,41.32`;

export const SAMPLE_BUNDLES: SampleBundle[] = [
  {
    id: 'retail-sales',
    name: 'Regional Retail Revenue Pipeline',
    domain: 'Commercial Operations',
    description:
      'Python/Pandas/SciPy pipeline with currency parsing, deduplication, median imputation, Welch t-test (Online vs In-Store), OLS regression, and monthly trends.',
    sourceFileName: 'sales_analysis.py',
    rawFileName: 'retail_sales_raw.csv',
    cleanedFileName: 'retail_sales_cleaned.csv',
    sourceCode: RETAIL_SOURCE_CODE,
    rawCsv: RETAIL_RAW_CSV,
    cleanedCsv: RETAIL_CLEANED_CSV,
  },
  {
    id: 'clinical-cohort',
    name: 'Clinical Biomarker Cohort Study',
    domain: 'Biostatistics',
    description:
      'Python/SciPy cohort pipeline featuring null deletion, mean imputation, 1.5×IQR outlier removal, One-Way ANOVA across treatment arms, and Chi-Square independence test.',
    sourceFileName: 'biomarker_pipeline.py',
    rawFileName: 'patients_raw.csv',
    cleanedFileName: 'patients_cleaned.csv',
    sourceCode: CLINICAL_SOURCE_CODE,
    rawCsv: CLINICAL_RAW_CSV,
    cleanedCsv: CLINICAL_CLEANED_CSV,
  },
];
