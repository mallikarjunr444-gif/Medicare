import streamlit as st

from services import EMERGENCY_MESSAGE, ask_watsonx, is_emergency, speak

st.set_page_config(page_title="MediCare", page_icon="🩺")
st.title("🩺 MediCare AI Assistant")
st.caption("AI health information only, not a doctor. In an emergency call 112.")

with st.sidebar:
    doctor = st.radio("Assistant", ["Dr. Smit", "Dr. Ananya"])
    language = st.selectbox("Language", ["English", "Hindi", "Kannada"])
    voice_on = st.toggle("Voice replies", True)
    if st.button("New chat"):
        st.session_state.messages = []

messages = st.session_state.setdefault("messages", [])
for m in messages:
    with st.chat_message(m["role"]):
        st.write(m["content"])

if prompt := st.chat_input("Describe how you are feeling"):
    messages.append({"role": "user", "content": prompt})
    st.chat_message("user").write(prompt)
    with st.chat_message("assistant"):
        try:
            if is_emergency(prompt):
                reply = EMERGENCY_MESSAGE
                st.error(reply)
            else:
                with st.spinner("Thinking..."):
                    reply = ask_watsonx(st.secrets, [dict(m) for m in messages], doctor, language)
                st.write(reply)
            messages.append({"role": "assistant", "content": reply})
        except Exception as e:
            messages.pop()
            st.error(str(e))
            st.stop()
        if voice_on:
            try:
                voice = "Kore" if doctor == "Dr. Ananya" else "Charon"
                st.audio(speak(st.secrets, reply, voice), format="audio/wav", autoplay=True)
            except Exception as e:
                st.warning(str(e))
