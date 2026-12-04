# MediCare Streamlit app (watsonx.ai + Gemini voice)

Standalone; does not change the rest of the project.

## Run
1. Install Python 3.10 or newer.
2. In this folder:

       python -m venv .venv
       .venv\Scripts\activate          (Mac/Linux: source .venv/bin/activate)
       pip install -r requirements.txt
       streamlit run app.py

Keys live in `.streamlit/secrets.toml` (git-ignored). Never commit it.

## IBM Cloud setup
1. Sign in at cloud.ibm.com.
2. Search "watsonx", open watsonx.ai, then launch IBM watsonx.
3. Choose the Dallas (us-south) region.
4. Create an API key and copy it.
5. Create a project (+) and copy the Project ID (Manage > General).
6. In Manage > Services and integrations, associate the watsonx.ai Runtime service.

The Gemini key needs no IBM integration; the app calls Gemini directly.
